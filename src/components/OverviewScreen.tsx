"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type CollectionInfo, type DocumentSummary, collectionHref, useAllDocuments, useCollections, useContentSearch } from "@/lib/api/cms";
import { formatWhen } from "@/lib/format";
import { useSession } from "@/store/session";
import { useStoredState } from "@/hooks/useRemembered";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { CAPS_LABEL, ErrorState, LoadingState, PageHeader, StatusPill, enterDelay } from "@/components/ui";

type Item = DocumentSummary & { collection: CollectionInfo };

/** How many latest changes the overview shows. */
const RECENT_COUNT = 8;
const FILTER = "glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white";
const hrefOf = (item: Item) => (item.collection.single ? collectionHref(item.collection) : `/content/${item.collection.name}/${item.key}`);

const COLUMNS: Column<Item>[] = [
  { label: "Name", cell: (item) => item.title, sub: (item) => item.collection.title, width: "55%" },
  { label: "Status", cell: (item) => <StatusPill status={item.status} />, width: "15%" },
  { label: "Changed", cell: (item) => formatWhen(item.updated_at) },
];

/** A card with a title that opens a page (a content type, or an item waiting to publish). */
function TitleCard({ href, title, index }: { href: string; title: string; index: number }) {
  return (
    <Link href={href} className="group animate-enter lift panel flex items-center justify-between gap-3 p-4 sm:p-5" style={enterDelay(index)}>
      <span className="min-w-0 truncate text-sm font-medium">{title}</span>
      <ArrowRight className="size-4 shrink-0 text-neutral-400 transition-transform duration-500 group-hover:translate-x-1 group-hover:text-black" />
    </Link>
  );
}

/** A section heading with a Type filter on the right; the chosen type is kept in this tab under `storeKey`. */
function useTypeFilter(storeKey: string, items: Item[], collections: CollectionInfo[]) {
  const [type, setType] = useStoredState(storeKey, "", "session");
  const types = collections.filter((collection) => items.some((item) => item.collection.name === collection.name));
  // A type with nothing in the list any more shows everything.
  const activeType = types.some((collection) => collection.name === type) ? type : "";
  const heading = (title: string) => (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
      <h2 className={CAPS_LABEL}>{title}</h2>
      <Dropdown label="Type" value={activeType} options={[{ value: "", label: "All types" }, ...types.map((collection) => ({ value: collection.name, label: collection.title }))]} onChange={setType} className={`${FILTER} ${activeType ? "text-black" : "text-neutral-600"}`} />
    </div>
  );
  return { heading, shown: items.filter((item) => !activeType || item.collection.name === activeType) };
}

/** What still waits to be published, as cards like the content types above (team review, 19 Dec); a click opens it. */
function WaitingCards({ items, collections }: { items: Item[]; collections: CollectionInfo[] }) {
  const { heading, shown } = useTypeFilter("cms:overview:waiting-type", items.filter((item) => item.status !== "published"), collections);
  return (
    <section className="mb-6">
      {heading("Waiting to publish")}
      {shown.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((item, index) => (
            <TitleCard key={`${item.collection.name}-${item.key}`} href={hrefOf(item)} title={item.title} index={index} />
          ))}
        </div>
      ) : (
        <p className="px-1 text-sm text-neutral-500">Everything is published</p>
      )}
    </section>
  );
}

/** The latest changes, as the CRM's tables: a type filter, and rows that scroll under fixed headings. */
function RecentTable({ items, collections }: { items: Item[]; collections: CollectionInfo[] }) {
  const router = useRouter();
  const recent = [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, RECENT_COUNT);
  const { heading, shown } = useTypeFilter("cms:overview:recent-type", recent, collections);
  return (
    <section className="mb-4">
      {heading("Recent changes")}
      <DataTable
        rows={shown}
        columns={COLUMNS}
        rowKey={(item) => `${item.collection.name}-${item.key}`}
        onRowClick={(item) => router.push(hrefOf(item))}
        pageSize={Infinity}
        minWidth={560}
        emptyText="Nothing changed yet"
        mobileCard={(item) => (
          <span className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{item.title}</span>
              <span className="block truncate text-xs text-neutral-500">
                {item.collection.title} · {formatWhen(item.updated_at)}
              </span>
            </span>
            <StatusPill status={item.status} />
          </span>
        )}
      />
    </section>
  );
}

/** #355 (19 Dec): one search over every content type, key and text (draft, else live; English or Arabic), at most 50. */
function ContentSearch({ collections }: { collections: CollectionInfo[] }) {
  const [text, setText] = useState("");
  // Asks the backend once the typing pauses, not on every key.
  const [words, setWords] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setWords(text), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const { data: hits, error } = useContentSearch(words);
  const titleOf = (name: string) => collections.find((collection) => collection.name === name)?.title ?? name;
  const isShort = words.trim().length > 0 && words.trim().length < 2;
  return (
    <section className="mb-4 space-y-2">
      <SearchBox value={text} onChange={setText} placeholder="Search all content" />
      {isShort && <p className="px-2 text-xs text-neutral-500">Type at least 2 letters</p>}
      {error && words.trim().length >= 2 && <p className="px-2 text-xs text-neutral-500">Search didn’t work: {error.message}</p>}
      {hits && words.trim().length >= 2 && (
        <div className="animate-enter panel p-2">
          {hits.length === 0 ? (
            <p className="p-3 text-sm text-neutral-500">Nothing matches “{words.trim()}”</p>
          ) : (
            <ul className="divide-y divide-dashed divide-neutral-200">
              {hits.map((hit) => (
                <li key={`${hit.collection}:${hit.key}`}>
                  <Link href={`/content/${hit.collection}/${encodeURIComponent(hit.key)}`} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-sm hover-white">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{hit.title}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        {titleOf(hit.collection)} · {hit.key}
                      </span>
                    </span>
                    <StatusPill status={hit.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {hits.length === 50 && <p className="px-3 pb-2 text-xs text-neutral-500">Showing the first 50: add a word to narrow it</p>}
        </div>
      )}
    </section>
  );
}

/** The start page: every content type the backend offers, then what still waits to be published and the latest changes. */
export function OverviewScreen() {
  const { user } = useSession();
  const { data: collections, error } = useCollections();
  const { data: items } = useAllDocuments(collections);
  if (error && !collections) return <ErrorState message={error.message} />;
  if (!collections) return <LoadingState />;
  return (
    <>
      <PageHeader title={user ? `Hello, ${user.full_name.split(" ")[0]}` : "Website content"} subtitle="Edit a draft, preview it, then publish." />
      <ContentSearch collections={collections} />
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {collections.map((collection, index) => (
          <TitleCard key={collection.name} href={collectionHref(collection)} title={collection.title} index={index + 1} />
        ))}
      </div>
      {/* Nothing shows until the lists have loaded. */}
      {items && (
        <>
          <WaitingCards items={items} collections={collections} />
          <RecentTable items={items} collections={collections} />
        </>
      )}
    </>
  );
}
