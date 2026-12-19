"use client";

import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { type CollectionInfo, type DocumentSummary, collectionHref, useAllDocuments, useCollections } from "@/lib/api/cms";
import { formatWhen } from "@/lib/format";
import { useSession } from "@/store/session";
import { CAPS_LABEL, ErrorState, LoadingState, PageHeader, StatusPill, enterDelay } from "@/components/ui";

type Item = DocumentSummary & { collection: CollectionInfo };

/** How many latest changes the overview shows. */
const RECENT_COUNT = 8;

/** One content type, as a card like the editor's parts (e.g. Hero section): its title, its first items' names. */
function CollectionCard({ collection, summary, index }: { collection: CollectionInfo; summary?: string; index: number }) {
  return (
    <Link href={collectionHref(collection)} className="group animate-enter lift panel flex items-center justify-between gap-3 p-4 sm:p-5" style={enterDelay(index)}>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{collection.title}</span>
        {summary && <span className="mt-0.5 block truncate text-xs text-neutral-500">{summary}</span>}
      </span>
      <ArrowRight className="size-4 shrink-0 text-neutral-400 transition-transform duration-500 group-hover:translate-x-1 group-hover:text-black" />
    </Link>
  );
}

/** One item as a link to its editor: name, type and when it changed, and its status. */
function ItemRow({ item }: { item: Item }) {
  return (
    <li>
      <Link href={item.collection.single ? collectionHref(item.collection) : `/content/${item.collection.name}/${item.key}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2.5 transition-colors hover-white">
        <span className="min-w-0 flex-1 basis-44">
          <span className="block truncate text-sm font-medium">{item.title}</span>
          <span className="block truncate text-xs text-neutral-500">
            {item.collection.title} · {formatWhen(item.updated_at)}
          </span>
        </span>
        <StatusPill status={item.status} />
      </Link>
    </li>
  );
}

/** A panel of items, or a short line when there are none. */
function ItemList({ title, items, empty }: { title: string; items: Item[]; empty: { icon: typeof CircleCheck; text: string } }) {
  return (
    <section className="animate-enter panel mb-4 p-4 sm:p-5">
      <h2 className={`px-3 pb-3 ${CAPS_LABEL}`}>{title}</h2>
      {items.length ? (
        <ul className="divide-y divide-dashed divide-neutral-200">
          {items.map((item) => (
            <ItemRow key={`${item.collection.name}-${item.key}`} item={item} />
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 px-3 py-2 text-sm text-neutral-400">
          <empty.icon className="size-4" /> {empty.text}
        </p>
      )}
    </section>
  );
}

/**
 * The start page: every content type the backend offers first, then what still waits to be published and the latest changes.
 */
export function OverviewScreen() {
  const { user } = useSession();
  const { data: collections, error } = useCollections();
  const { data: items } = useAllDocuments(collections);
  if (error && !collections) return <ErrorState message={error.message} />;
  if (!collections) return <LoadingState />;
  const all = items ?? [];
  // A card's line: its first items' names, as on the editor's cards.
  const summaryOf = (collection: CollectionInfo) => items && (all.filter((item) => item.collection.name === collection.name).slice(0, 4).map((item) => item.title).join(" · ") || "Empty");
  const recent = [...all].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, RECENT_COUNT);
  return (
    <>
      <PageHeader title={user ? `Hello, ${user.full_name.split(" ")[0]}` : "Website content"} subtitle="Edit a draft, preview it, then publish." />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {collections.map((collection, index) => (
          <CollectionCard key={collection.name} collection={collection} summary={collection.single ? undefined : summaryOf(collection)} index={index + 1} />
        ))}
      </div>
      {/* Nothing shows until the lists have loaded. */}
      {items && (
        <>
          <ItemList title="Waiting to publish" items={all.filter((item) => item.status !== "published")} empty={{ icon: CircleCheck, text: "Everything is published" }} />
          {recent.length > 0 && <ItemList title="Recent changes" items={recent} empty={{ icon: CircleCheck, text: "" }} />}
        </>
      )}
    </>
  );
}
