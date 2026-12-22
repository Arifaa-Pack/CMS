"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type CollectionInfo, type DocumentSummary, collectionHref, useAllDocuments, useCollections } from "@/lib/api/cms";
import { formatWhen } from "@/lib/format";
import { useSession } from "@/store/session";
import { useStoredState } from "@/hooks/useRemembered";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { ErrorState, LoadingState, PageHeader, StatusPill, enterDelay } from "@/components/ui";
import { PageTitle } from "@/components/PageTitle";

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

/** The overview's two lists, each on its own page (/?list=…) opened from its card. */
const LISTS = [
  { id: "waiting", title: "Waiting To Publish", empty: "Everything is published" },
  { id: "recent", title: "Recent Changes", empty: "Nothing changed yet" },
] as const;
type ListId = (typeof LISTS)[number]["id"];

/** One list as the CRM's tables: a Type filter, and rows that scroll under fixed headings. */
function ItemTable({ items, collections, listId, emptyText }: { items: Item[]; collections: CollectionInfo[]; listId: ListId; emptyText: string }) {
  const router = useRouter();
  const [type, setType] = useStoredState(`cms:overview:${listId}-type`, "", "session");
  const types = collections.filter((collection) => items.some((item) => item.collection.name === collection.name));
  // A type with nothing in the list any more shows everything.
  const activeType = types.some((collection) => collection.name === type) ? type : "";
  // Kept in this tab, as on the content lists.
  const [search, setSearch] = useStoredState(`cms:overview:${listId}-search`, "", "session");
  const needle = search.trim().toLowerCase();
  return (
    <section className="animate-enter mb-4">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <Dropdown label="Type" value={activeType} options={[{ value: "", label: "All Types" }, ...types.map((collection) => ({ value: collection.name, label: collection.title }))]} onChange={setType} className={`${FILTER} ${activeType ? "text-black" : "text-neutral-600"}`} />
      </div>
      <DataTable
        rows={items.filter((item) => (!activeType || item.collection.name === activeType) && (!needle || `${item.title} ${item.key}`.toLowerCase().includes(needle)))}
        columns={COLUMNS}
        rowKey={(item) => `${item.collection.name}-${item.key}`}
        onRowClick={(item) => router.push(hrefOf(item))}
        pageSize={Infinity}
        minWidth={560}
        emptyText={needle || activeType ? "Nothing matches" : emptyText}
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

const rowsOf = (listId: ListId, items: Item[]) => (listId === "waiting" ? items.filter((item) => item.status !== "published") : [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, RECENT_COUNT));

/** Waiting to publish or Recent changes on a page of its own (team review, 19 Dec), opened from its card. */
function ListPage({ list, items, collections }: { list: (typeof LISTS)[number]; items?: Item[]; collections: CollectionInfo[] }) {
  return (
    <>
      <header className="animate-enter mb-4">
        <Link href="/" className="group mb-3 inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-black">
          <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" /> Overview
        </Link>
        <PageTitle>{list.title}</PageTitle>
      </header>
      {items ? <ItemTable items={rowsOf(list.id, items)} collections={collections} listId={list.id} emptyText={list.empty} /> : <LoadingState />}
    </>
  );
}

/** The start page: every content type the backend offers, then the two lists as cards (each opens its own page). */
export function OverviewScreen() {
  const { user } = useSession();
  const { data: collections, error } = useCollections();
  const { data: items } = useAllDocuments(collections);
  const listId = useSearchParams().get("list");
  const openList = LISTS.find((list) => list.id === listId);
  if (error && !collections) return <ErrorState message={error.message} />;
  if (!collections) return <LoadingState />;
  if (openList) return <ListPage list={openList} items={items} collections={collections} />;
  return (
    <>
      <PageHeader title={user ? `Hello, ${user.full_name.split(" ")[0]}` : "Website Content"} subtitle="Edit a draft, preview it, then publish." />
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {collections.map((collection, index) => (
          <TitleCard key={collection.name} href={collectionHref(collection)} title={collection.title} index={index + 1} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {LISTS.map((list, index) => (
          <TitleCard key={list.id} href={`/?list=${list.id}`} title={list.title} index={index} />
        ))}
      </div>
    </>
  );
}
