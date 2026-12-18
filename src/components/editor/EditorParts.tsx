"use client";

import { ArrowRight, GripVertical, Languages, Plus, Trash2 } from "lucide-react";
import { type PointerEvent, type ReactNode, useState } from "react";
import { FormCard } from "@/components/forms";
import { Button, CAPS_LABEL, SegmentedControl, enterDelay } from "@/components/ui";
import { Fields, type JsonSchema, type Lang, isMedia, resolve, typeOf } from "@/components/editor/SchemaForm";
import { isAdvanced, labelOf } from "@/components/editor/fieldRules";
import { canRestore } from "@/config/roles";
import { useCollections } from "@/lib/api/cms";
import { useSession } from "@/store/session";

/**
 * The editor as the CRM's forms (team review, 19 Dec): the document's parts as cards; a click opens that part alone in a
 * form card (Save / Cancel). A list of groups (a page's sections, FAQs) opens as its items, and each item opens alone.
 */
export const MAIN_PART = "main";

type Record_ = Record<string, unknown>;

export interface Part {
  id: string;
  title: string;
  kind: "fields" | "object" | "list";
  /** "fields": the top-level fields it holds; "object" / "list": the one field. */
  schema: JsonSchema;
}

const LANGUAGES = [
  { id: "en", label: "English", icon: Languages },
  { id: "ar", label: "العربية" },
] as const;

/** Plain fields together as "Details"; every group and every list of groups is a part of its own. A technical group or
 * list is a part for the manager and the MD only. */
export function partsOf(root: JsonSchema, collection: string, canSeeAdvanced: boolean): Part[] {
  const plain: Record<string, JsonSchema> = {};
  const parts: Part[] = [];
  for (const [name, raw] of Object.entries(root.properties ?? {})) {
    const node = resolve(raw, root);
    if (!canSeeAdvanced && isAdvanced(name, node, collection) && typeOf(node) === "object" && !isMedia(node)) continue;
    const type = typeOf(node);
    const title = labelOf(name, node);
    if (type === "object" && node.properties && !isMedia(node)) parts.push({ id: name, title, kind: "object", schema: node });
    else if (type === "array" && typeOf(resolve(node.items, root)) === "object" && !isMedia(resolve(node.items, root))) parts.push({ id: name, title, kind: "list", schema: node });
    else plain[name] = raw;
  }
  const required = (root.required ?? []).filter((name) => name in plain);
  return Object.keys(plain).length ? [{ id: MAIN_PART, title: "Details", kind: "fields", schema: { properties: plain, required } }, ...parts] : parts;
}

/** What an item is called: its heading, title, name or question, else "Section 2". */
export function itemLabel(item: unknown, itemSchema: JsonSchema, index: number) {
  const source = (item && typeof item === "object" ? item : {}) as Record_;
  const label = source.heading ?? source.title ?? source.name ?? source.question ?? source.label ?? source.section_id;
  return label ? String(label) : `${itemSchema.title || "Item"} ${index + 1}`;
}

/** The parts as cards; a click opens one. A list shows its first items' names under its title. */
export function PartCards({ parts, english, root, onOpen }: { parts: Part[]; english: Record_; root: JsonSchema; onOpen: (part: string) => void }) {
  const summary = (part: Part) => {
    if (part.kind !== "list") return undefined;
    const items = Array.isArray(english[part.id]) ? (english[part.id] as unknown[]) : [];
    const itemSchema = resolve(part.schema.items, root);
    return items.slice(0, 4).map((item, index) => itemLabel(item, itemSchema, index)).join(" · ") || "Empty";
  };
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {parts.map((part, index) => (
        <button key={part.id} type="button" onClick={() => onOpen(part.id)} className="group animate-enter lift panel flex items-center justify-between gap-3 p-4 text-left sm:p-5" style={enterDelay(index)}>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{part.title}</span>
            {summary(part) && <span className="mt-0.5 block truncate text-xs text-neutral-500">{summary(part)}</span>}
          </span>
          <ArrowRight className="size-4 shrink-0 text-neutral-400 transition-transform duration-500 group-hover:translate-x-1 group-hover:text-black" />
        </button>
      ))}
    </div>
  );
}

interface PartFormProps {
  part: Part;
  /** The open item of a list part (its position), or null for the list itself. */
  item: number | null;
  root: JsonSchema;
  collection: string;
  lang: Lang;
  onLang: (lang: Lang) => void;
  data: Record_;
  english: Record_;
  onChange: (next: Record_) => void;
  /** Moves or removes a list part's items in both languages, so each Arabic item stays with its English one. */
  onListChange: (change: (items: unknown[]) => unknown[]) => void;
  onSave: () => void;
  onCancel: () => void;
  onOpenItem: (index: number) => void;
  canSave: boolean;
  /** Extra content for the card (the position in lists, the Google preview). */
  extra?: ReactNode;
}

/** One part in a CRM form card: the language switch, its fields, then Save / Cancel. A list part lists its items. */
export function PartForm({ part, item, root, collection, lang, onLang, data, english, onChange, onListChange, onSave, onCancel, onOpenItem, canSave, extra }: PartFormProps) {
  const { role } = useSession();
  const { data: collections } = useCollections();
  const ctx = { root, lang, collection, collections: collections?.map((entry) => entry.name), canSeeAdvanced: canRestore(role), countChars: part.id === "seo" };
  // The item being dragged by its handle (team review, 19 Dec: drag instead of arrows).
  const [dragged, setDragged] = useState<number | null>(null);
  const languageSwitch = (
    <div className="flex">
      <SegmentedControl options={LANGUAGES} value={lang} onChange={onLang} label="Language" />
    </div>
  );
  const arabicNote = lang === "ar" && <p className="px-1 text-xs text-neutral-500">An empty field shows the English text.</p>;

  if (part.kind === "list") {
    const itemSchema = resolve(part.schema.items, root);
    const items = Array.isArray(data[part.id]) ? [...(data[part.id] as unknown[])] : [];
    const englishItems = Array.isArray(english[part.id]) ? (english[part.id] as unknown[]) : [];
    // Arabic follows the English items one by one, so items are added, moved and removed in English.
    const followsEnglish = lang === "ar";
    const count = followsEnglish ? englishItems.length : items.length;
    const setItems = (next: unknown[]) => onChange({ ...data, [part.id]: next });
    // One past the end is a new item: it joins the list with its first change, so Cancel leaves nothing behind.
    if (item !== null && (item < count || (item === count && !followsEnglish))) {
      const set = (next: unknown) => setItems(Object.assign(Array.from({ length: Math.max(items.length, item + 1) }, (_, i) => items[i] ?? {}), { [item]: next }));
      return (
        <FormCard title={itemLabel(englishItems[item] ?? items[item], itemSchema, item)} submitLabel="Save" canSubmit={canSave} onSubmit={onSave} onCancel={onCancel}>
          {languageSwitch}
          {arabicNote}
          <Fields key={item} schema={itemSchema} value={items[item]} english={englishItems[item]} ctx={ctx} onChange={set} />
        </FormCard>
      );
    }
    const move = (from: number, to: number) =>
      onListChange((list) => {
        const next = [...list];
        next.splice(to, 0, ...next.splice(from, 1));
        return next;
      });
    // The pointer is captured by the handle, so the row under it is found by position (works with touch too).
    const dragOver = (event: PointerEvent) => {
      const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-item]");
      const over = row ? Number(row.dataset.item) : null;
      if (dragged === null || over === null || over === dragged) return;
      move(dragged, over);
      setDragged(over);
    };
    return (
      <section className="animate-enter panel space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={CAPS_LABEL}>{part.title}</p>
          {!followsEnglish && (
            <Button onClick={() => onOpenItem(items.length)}>
              <Plus className="size-4" /> Add
            </Button>
          )}
        </div>
        {languageSwitch}
        <ul className="divide-y divide-dashed divide-neutral-200">
          {count === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-400">{followsEnglish ? "Add items in English first" : "Nothing here yet"}</li>}
          {Array.from({ length: count }, (_, index) => (
            <li key={index} data-item={index} className={`group flex items-center gap-1 rounded-2xl pr-2 transition-colors hover-white ${dragged === index ? "bg-white shadow-md" : ""}`}>
              <button type="button" onClick={() => onOpenItem(index)} className="min-w-0 flex-1 px-3 py-3 text-left">
                <span className="block truncate text-sm font-medium">{itemLabel(englishItems[index] ?? items[index], itemSchema, index)}</span>
              </button>
              {!followsEnglish && (
                <>
                  <button
                    type="button"
                    aria-label="Drag to reorder (or use the arrow keys)"
                    onPointerDown={(event) => (event.currentTarget.setPointerCapture(event.pointerId), setDragged(index))}
                    onPointerMove={dragOver}
                    onPointerUp={() => setDragged(null)}
                    onPointerCancel={() => setDragged(null)}
                    onKeyDown={(event) => {
                      const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : -1;
                      if (to < 0 || to >= count) return;
                      event.preventDefault();
                      move(index, to);
                      // Rows are kept by position, so the moved item's handle is the one at its new place.
                      event.currentTarget.closest("ul")?.querySelector<HTMLElement>(`[data-item="${to}"] [aria-label^="Drag"]`)?.focus();
                    }}
                    className="grid size-8 cursor-grab touch-none place-items-center rounded-full hover-white active:cursor-grabbing"
                  >
                    <GripVertical className="size-3.5" />
                  </button>
                  <button type="button" onClick={() => onListChange((list) => list.filter((_, i) => i !== index))} aria-label="Remove" className="press grid size-8 place-items-center rounded-full hover-white">
                    <Trash2 className="size-3.5" />
                  </button>
                </>
              )}
              <ArrowRight className="size-4 shrink-0 text-neutral-300 transition-transform duration-500 group-hover:translate-x-1 group-hover:text-black" />
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!canSave} onClick={onSave}>
            Save
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </section>
    );
  }

  return (
    <FormCard title={part.title} submitLabel="Save" canSubmit={canSave} onSubmit={onSave} onCancel={onCancel}>
      {languageSwitch}
      {arabicNote}
      {part.kind === "object" ? (
        <Fields schema={part.schema} value={data[part.id]} english={english[part.id]} ctx={ctx} onChange={(next) => onChange({ ...data, [part.id]: next })} />
      ) : (
        <Fields schema={part.schema} value={data} english={english} ctx={ctx} onChange={(next) => onChange(next as Record_)} />
      )}
      {extra}
    </FormCard>
  );
}

/** The address of a part (and item) inside this document's page; no part is the document's cards. */
export const partQuery = (part: string | null, item: number | null = null) => (part ? `?part=${encodeURIComponent(part)}${item !== null ? `&item=${item}` : ""}` : "");

/** The part and item in the address, checked against the document's parts. A document with one part opens it. */
export function openPartOf(parts: Part[], search: URLSearchParams) {
  const part = parts.find((entry) => entry.id === search.get("part")) ?? (parts.length === 1 ? parts[0] : null);
  const rawItem = search.get("item");
  const item = part?.kind === "list" && rawItem !== null && /^\d+$/.test(rawItem) ? Number(rawItem) : null;
  return { part, item };
}
