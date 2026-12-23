"use client";

import { useMemo } from "react";
import { type JsonSchema, isMedia, resolve, typeOf } from "@/components/editor/SchemaForm";
import { MAIN_PART, partQuery, partsOf } from "@/components/editor/EditorParts";
import { isAdvanced, labelOf } from "@/components/editor/fieldRules";
import { shortTitleOf } from "@/components/Shell";
import { buttonResults } from "@/components/search/searchButtons";
import { canRestore } from "@/config/roles";
import { type CollectionInfo, collectionHref, useAllDocuments, useCollections, useMedia } from "@/lib/api/cms";
import { useSession } from "@/store/session";

export interface SearchResult {
  key: string;
  title: string;
  subtitle: string;
  trailing: string;
  href: string;
  /** Other words that find it (a field's raw name, an item's key). */
  words?: string;
}

/** How many of each kind show, so one big type doesn't push the rest out of view. */
const LIMIT = { items: 12, buttons: 8, fields: 12, media: 6 };

/** A word without a plural "s", so "phones" finds "Phone". */
const stem = (word: string) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);
const wordsIn = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem);

/** Word by word, in any order (as in the CRM, 23 Dec): every typed word starts a word of the name or its other words. */
function matchesWords(typed: string[], text: string) {
  const words = wordsIn(text);
  const joined = words.slice(0, -1).map((word, index) => word + words[index + 1]);
  return typed.every((part) => words.some((word) => word.startsWith(part)) || joined.some((pair) => pair.startsWith(part)));
}

/** The pages and the overview's two lists. */
function pageResults(canSeeDeleted: boolean): SearchResult[] {
  const pages = [
    { title: "Overview", subtitle: "Home", href: "/", words: "home dashboard" },
    { title: "Waiting To Publish", subtitle: "Overview", href: "/?list=waiting", words: "drafts unpublished" },
    { title: "Recent Changes", subtitle: "Overview", href: "/?list=recent", words: "history edited" },
    { title: "Media Library", subtitle: "Files", href: "/media", words: "images videos files upload" },
    ...(canSeeDeleted ? [{ title: "Deleted Items", subtitle: "Files", href: "/deleted", words: "trash restore bin" }] : []),
  ];
  return pages.map((page) => ({ ...page, key: `page:${page.href}`, trailing: "Page" }));
}

/** A group's fields (or a list's item fields) at every level, as in the CRM (23 Dec): a field inside a group inside a
 * section is found too, with its whole place ("Site Settings · Contact · Address · City"), also by its groups' names
 * with its own ("button label"). */
const MAX_DEPTH = 4;

/** Every field of a content type, from its schema: a part's name and the fields inside it. For a type with one item
 * (Site settings) the result opens that part; for a list type it opens the list (each item has the field). */
function fieldResults(collection: CollectionInfo, canSeeAdvanced: boolean): SearchResult[] {
  const root = collection.json_schema as JsonSchema;
  const typeTitle = shortTitleOf(collection);
  const base = collectionHref(collection);
  const results: SearchResult[] = [];
  for (const part of partsOf(root, collection.name, canSeeAdvanced)) {
    const href = collection.single ? `${base}${partQuery(part.id)}` : base;
    const where = collection.single ? typeTitle : `${typeTitle} · each item`;
    if (part.id !== MAIN_PART) results.push({ key: `part:${collection.name}:${part.id}`, title: part.title, subtitle: where, trailing: "Section", href, words: part.id });
    const walk = (holder: JsonSchema, place: string, keyPath: string, parents: string, depth: number) => {
      for (const [name, raw] of Object.entries(holder.properties ?? {})) {
        const node = resolve(raw, root);
        if (!canSeeAdvanced && isAdvanced(name, node, collection.name)) continue;
        const title = labelOf(name, node);
        results.push({ key: `field:${collection.name}:${keyPath}.${name}`, title, subtitle: place, trailing: typeOf(node) === "array" ? "List" : "Field", href, words: `${name} ${parents}` });
        if (depth >= MAX_DEPTH) continue;
        // The fields inside a group, or inside each item of a list of groups (not a picture's own fields).
        const inner = typeOf(node) === "array" ? resolve(node.items, root) : node;
        if (typeOf(inner) === "object" && inner.properties && !isMedia(inner)) walk(inner, `${place} · ${title}`, `${keyPath}.${name}`, `${parents} ${title}`, depth + 1);
      }
    };
    walk(part.kind === "list" ? resolve(part.schema.items, root) : part.schema, part.id === MAIN_PART ? where : `${where} · ${part.title}`, part.id, part.id === MAIN_PART ? "" : part.title, 1);
  }
  return results;
}

/** Search across the CMS: pages, content types, every item, every field (from the schemas) and the media files. */
export function useGlobalSearch(query: string): SearchResult[] {
  const { role } = useSession();
  const canSeeAdvanced = canRestore(role);
  const { data: collections } = useCollections();
  const { data: documents } = useAllDocuments(collections);
  const { data: media } = useMedia();

  // The fields only change with the schemas, so they are worked out once, not on every key press.
  const fields = useMemo(() => (collections ?? []).flatMap((collection) => fieldResults(collection, canSeeAdvanced)), [collections, canSeeAdvanced]);

  return useMemo(() => {
    const typed = wordsIn(query);
    const matches = (result: SearchResult) => matchesWords(typed, `${result.title} ${result.words ?? ""}`);
    const types: SearchResult[] = (collections ?? []).map((collection) => ({
      key: `type:${collection.name}`, title: shortTitleOf(collection), subtitle: collection.single ? "Content · one page" : "Content", trailing: "Type", href: collectionHref(collection), words: `${collection.name} ${collection.title}`,
    }));
    const fixed = [...pageResults(canSeeAdvanced), ...types];
    if (typed.length === 0) return fixed;

    const items: SearchResult[] = (documents ?? []).map((document) => ({
      key: `item:${document.collection.name}:${document.key}`, title: document.title || document.key, subtitle: shortTitleOf(document.collection), trailing: document.collection.single ? "Page" : "Item",
      href: `/content/${document.collection.name}/${encodeURIComponent(document.key)}`, words: document.key,
    }));
    const files: SearchResult[] = (media ?? []).map((file) => ({
      key: `media:${file.id}`, title: file.filename, subtitle: "Media Library", trailing: file.content_type.split("/")[0] || "File", href: "/media",
    }));
    // A single-page type is already its own item, so its item result is left out.
    const shownItems = items.filter((item) => item.trailing !== "Page" || !types.some((type) => type.href === item.href));
    return [
      ...fixed.filter(matches),
      ...buttonResults(canSeeAdvanced).filter(matches).slice(0, LIMIT.buttons),
      ...shownItems.filter(matches).slice(0, LIMIT.items),
      ...fields.filter(matches).slice(0, LIMIT.fields),
      ...files.filter(matches).slice(0, LIMIT.media),
    ];
  }, [query, collections, documents, media, fields, canSeeAdvanced]);
}
