"use client";

import { ArrowLeft, ArrowRight, History, Pencil } from "lucide-react";
import { useState } from "react";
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
import { FiltersButton } from "@/components/FiltersButton";
import { type PhoneDetailsContent, PhoneAction } from "@/components/PhoneAccordion";
import { iconOf, shortTitleOf } from "@/components/Shell";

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

/** Phone and tablet (as the CRM): an item's name and type; opened, its state, when it changed and Edit. */
const itemCard = (item: Item) => (
  <>
    <span className="block truncate text-sm font-semibold max-lg:line-clamp-2 max-lg:whitespace-normal max-lg:wrap-break-word">{item.title}</span>
    <span className="mt-0.5 block truncate text-xs text-neutral-600">{item.collection.title}</span>
  </>
);
const itemDetails = (item: Item): PhoneDetailsContent => ({
  facts: [
    ["Status", <StatusPill key="status" status={item.status} />],
    ["Changed", formatWhen(item.updated_at)],
  ],
  actions: <PhoneAction icon={Pencil} label="Edit" href={hrefOf(item)} />,
});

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
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const typePicker = <Dropdown label="Type" value={activeType} options={[{ value: "", label: "All Types" }, ...types.map((collection) => ({ value: collection.name, label: collection.title }))]} onChange={setType} className={`${FILTER} max-lg:w-full ${activeType ? "text-black" : "text-neutral-600"}`} />;
  return (
    <section className="animate-enter mb-4">
      <div className="mb-4 hidden flex-wrap items-center gap-2 lg:flex">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        {typePicker}
      </div>
      {/* Phone and tablet (as the CRM): search and the filter icon in one line; a tap on the icon shows the Type filter. */}
      <div className="relative z-10 mb-4 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchBox value={search} onChange={setSearch} placeholder="Search" />
          </div>
          <FiltersButton isOpen={areFiltersOpen} count={activeType ? 1 : 0} onToggle={() => setAreFiltersOpen((open) => !open)} />
        </div>
        {areFiltersOpen && <div className="animate-enter mt-2">{typePicker}</div>}
      </div>
      <DataTable
        rows={items.filter((item) => (!activeType || item.collection.name === activeType) && (!needle || `${item.title} ${item.key}`.toLowerCase().includes(needle)))}
        columns={COLUMNS}
        rowKey={(item) => `${item.collection.name}-${item.key}`}
        onRowClick={(item) => router.push(hrefOf(item))}
        // 20 a page, like every other list (Waiting To Publish can grow long with real content).
        minWidth={560}
        emptyText={needle || activeType ? "Nothing matches" : emptyText}
        mobileCard={itemCard}
        phoneDetails={itemDetails}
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
        {/* Phone and tablet (team, 23 Dec): just the arrow. */}
        <Link href="/" aria-label="Back to Overview" className="group mb-3 inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-black">
          <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1 max-lg:size-5" /> <span className="max-lg:hidden">Overview</span>
        </Link>
        <PageTitle>{list.title}</PageTitle>
      </header>
      {items ? <ItemTable items={rowsOf(list.id, items)} collections={collections} listId={list.id} emptyText={list.empty} /> : <LoadingState />}
    </>
  );
}

/**
 * Phone and tablet (as the CRM's overview): what needs attention first: two numbers (each opens its list), then Recent Changes
 * and every content type as a small icon tile (the same icons as the menu).
 */
function PhoneOverview({ collections, items }: { collections: CollectionInfo[]; items?: Item[] }) {
  // Team (24 Dec): one spinner until the content has loaded, not cards with empty numbers.
  if (!items) return <div className="lg:hidden"><LoadingState /></div>;
  const waiting = items ? rowsOf("waiting", items) : [];
  const recent = items ? rowsOf("recent", items) : [];
  const numbers = [
    { id: "waiting", label: "Waiting To Publish", count: waiting.length },
    { id: "recent", label: "Recent Changes", count: recent.length },
  ];
  return (
    <div className="space-y-5 lg:hidden">
      <div className="grid grid-cols-2 gap-3">
        {numbers.map((number, index) => (
          <Link key={number.id} href={`/?list=${number.id}`} className="animate-enter lift panel block p-4" style={enterDelay(index)}>
            <span className="block text-[11px] font-semibold tracking-widest text-neutral-500 uppercase">{number.label}</span>
            <span className="mt-1 block text-2xl font-semibold">{items ? number.count : "–"}</span>
          </Link>
        ))}
      </div>
      <section>
        <h2 className="mb-2 px-1 text-sm font-semibold">Content</h2>
        <div className="grid grid-cols-2 gap-2">
          {/* Team (24 Dec): Recent Changes first among the content tiles (a card, as on a laptop); its page has the search box. */}
          <Link href="/?list=recent" className="animate-enter lift panel flex items-center gap-2.5 px-3 py-3">
            <History className="size-4 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 text-sm leading-tight font-medium">Recent Changes</span>
          </Link>
          {collections.map((collection, index) => {
            const Icon = iconOf(collection.name);
            return (
              <Link key={collection.name} href={collectionHref(collection)} className="animate-enter lift panel flex items-center gap-2.5 px-3 py-3" style={enterDelay(index)}>
                <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                {/* Team (24 Dec): a long name ("Quality Line Stations") wraps to a second line, never cut to "…". */}
                <span className="min-w-0 text-sm leading-tight font-medium">{shortTitleOf(collection)}</span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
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
      <PhoneOverview collections={collections} items={items} />
      <div className="mb-6 grid grid-cols-1 gap-3 max-lg:hidden sm:grid-cols-2 xl:grid-cols-3">
        {collections.map((collection, index) => (
          <TitleCard key={collection.name} href={collectionHref(collection)} title={collection.title} index={index + 1} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 max-lg:hidden sm:grid-cols-2 xl:grid-cols-3">
        {LISTS.map((list, index) => (
          <TitleCard key={list.id} href={`/?list=${list.id}`} title={list.title} index={index} />
        ))}
      </div>
    </>
  );
}
