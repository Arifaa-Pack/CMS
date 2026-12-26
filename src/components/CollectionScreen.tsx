"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type BulkAction, type DocumentSummary, runOnMany, useCollections, useDocuments } from "@/lib/api/cms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button, ErrorState, LoadingState, PageHeader, StatusPill } from "@/components/ui";
import { FormCard, TextInput } from "@/components/forms";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { FiltersButton } from "@/components/FiltersButton";
import { PhoneAction } from "@/components/PhoneAccordion";
import { formatWhen } from "@/lib/format";
import { useStoredState } from "@/hooks/useRemembered";

/** The one short line under each page's title (hero). */
const PAGE_LINES: Record<string, string> = {
  pages: "Website pages and their sections.",
  families: "The product groups on the website.",
  products: "The products shown on the website.",
  tour_chapters: "The chapters of the factory film.",
  stations: "The quality checks on the line.",
  faqs: "Questions and answers.",
  certificates: "Quality certificates.",
  clients: "Client logos.",
  industries: "The trades that use our products.",
  stories: "What clients say.",
  leadership: "The CEO and the directors.",
};

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}$/;

type StatusFilter = "" | "WAITING" | "NEVER";
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "", label: "All" },
  { value: "WAITING", label: "Not Published" },
  // #173 (16 Dec): the drafts nobody published yet, e.g. the ERP items the CRM sent as new products
  { value: "NEVER", label: "Never Published" },
];

/** Team review (19 Dec): lists sort by the website's order (default), name, last change or status. */
type SortBy = "" | "NAME" | "CHANGED" | "STATUS";
const SORTS: { value: SortBy; label: string }[] = [
  { value: "", label: "Website Order" },
  { value: "NAME", label: "Name" },
  { value: "CHANGED", label: "Last Changed" },
  { value: "STATUS", label: "Status" },
];
const STATUS_ORDER: Record<string, number> = { draft: 0, changed: 1, published: 2 };
const sorted = (documents: DocumentSummary[], by: SortBy) => {
  if (!by) return documents;
  const compare: Record<Exclude<SortBy, "">, (a: DocumentSummary, b: DocumentSummary) => number> = {
    NAME: (a, b) => a.title.localeCompare(b.title),
    CHANGED: (a, b) => b.updated_at.localeCompare(a.updated_at),
    STATUS: (a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || a.title.localeCompare(b.title),
  };
  return [...documents].sort(compare[by]);
};

const COLUMNS: Column<DocumentSummary>[] = [
  { label: "Name", cell: (document) => document.title, width: "44%" },
  { label: "Status", cell: (document) => <StatusPill status={document.status} />, width: "26%" },
  { label: "Changed", cell: (document) => formatWhen(document.updated_at), width: "24%" },
];

/** A new document needs its key: the short name in its address (e.g. ac-8325), lower case, never changed later. */
function NewDocument({ collection, existing, onCancel }: { collection: string; existing: string[]; onCancel: () => void }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const isTaken = existing.includes(key);
  return (
    <FormCard title="New" submitLabel="Create" canSubmit={KEY_PATTERN.test(key) && !isTaken} onCancel={onCancel} onSubmit={() => router.push(`/content/${collection}/${key}`)}>
      <TextInput label="Web Address Name" autoFocus value={key} onChange={(event) => setKey(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className="max-w-sm" />
      <p className="px-1 text-xs text-neutral-500">{isTaken ? "This name is already used" : "Lower-case letters, numbers and dashes. It can't be changed later."}</p>
    </FormCard>
  );
}

/** The documents of one content type, in display order, with their state. A one-document type opens straight away. */
export function CollectionScreen({ collection }: { collection: string }) {
  const router = useRouter();
  const { data: collections } = useCollections();
  const { data: documents, error } = useDocuments(collection);
  const [isAdding, setIsAdding] = useState(false);
  // Kept in this tab, so back from an item finds the list as it was.
  const [search, setSearch] = useStoredState(`cms:search:${collection}`, "", "session");
  const [status, setStatus] = useStoredState<StatusFilter>(`cms:status:${collection}`, "", "session");
  const [sortBy, setSortBy] = useStoredState<SortBy>(`cms:sort:${collection}`, "");
  // Team review (19 Dec): ticked items, to publish, take off or delete many at once (e.g. the ERP import's new drafts).
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [isBusy, setIsBusy] = useState(false);
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const info = collections?.find((item) => item.name === collection);

  // Site settings and other single types have one document, named after the type.
  useEffect(() => {
    if (info?.single) router.replace(`/content/${collection}/${documents?.[0]?.key ?? collection}`);
  }, [info, documents, collection, router]);

  if (error && !documents) return <ErrorState message={error.message} />;
  // A one-document type is on its way to the editor: never flash its list.
  if (!documents || !collections || info?.single) return <LoadingState />;
  if (!info) return <ErrorState message="This content type doesn't exist" />;
  const needle = search.trim().toLowerCase();
  const shown = sorted(documents, sortBy).filter(
    (document) =>
      (status !== "WAITING" || document.status !== "published") &&
      (status !== "NEVER" || document.published_version === null) &&
      (!needle || `${document.title} ${document.key}`.toLowerCase().includes(needle)),
  );
  const open = (document: DocumentSummary) => router.push(`/content/${collection}/${document.key}`);
  const picked = shown.filter((document) => chosen.has(document.key));
  const isAllChosen = shown.length > 0 && picked.length === shown.length;
  const toggle = (key: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const run = (action: BulkAction, documents: DocumentSummary[]) => {
    setIsBusy(true);
    void runOnMany(collection, documents.map((document) => document.key), action).then(() => (setChosen(new Set()), setIsBusy(false)));
  };
  const toPublish = picked.filter((document) => document.status !== "published");
  const toTakeOff = picked.filter((document) => document.published_version !== null);
  const plural = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;
  const columns: Column<DocumentSummary>[] = [
    {
      label: "",
      cell: (document) => <input type="checkbox" checked={chosen.has(document.key)} onChange={() => toggle(document.key)} onClick={(event) => event.stopPropagation()} aria-label={`Select ${document.title}`} className="size-4 accent-black" />,
      // A fixed 3rem (its padding plus the box), not a share of the table: at 1024 px 6% left 9 px and cut the box (team, 26 Dec).
      width: "3rem",
    },
    ...COLUMNS,
  ];

  const filterClass = (isSet: boolean) => `glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white max-lg:w-full ${isSet ? "text-black" : "text-neutral-600"}`;
  const filters = (
    <>
      <Dropdown label="Status" value={status} options={STATUS_FILTERS} onChange={(next) => setStatus(next as StatusFilter)} className={filterClass(Boolean(status))} />
      <Dropdown label="Sort" value={sortBy} options={SORTS} onChange={(next) => setSortBy(next as SortBy)} className={filterClass(Boolean(sortBy))} />
    </>
  );

  return (
    <>
      <PageHeader title={info.title} subtitle={PAGE_LINES[collection]}>
        {!isAdding && (
          <Button onClick={() => setIsAdding(true)} className="max-lg:hidden">
            New
          </Button>
        )}
      </PageHeader>
      {isAdding && (
        <div className="mb-4">
          <NewDocument collection={collection} existing={documents.map((document) => document.key)} onCancel={() => setIsAdding(false)} />
        </div>
      )}
      <div className="mb-4 hidden flex-wrap items-center gap-2 lg:flex">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        {filters}
      </div>
      {/* Phone and tablet (as the CRM): search, the filter icon and a round + in one line; a tap on the icon shows the filters. */}
      <div className="relative z-10 mb-4 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchBox value={search} onChange={setSearch} placeholder="Search" />
          </div>
          <FiltersButton isOpen={areFiltersOpen} count={Number(Boolean(status)) + Number(Boolean(sortBy))} onToggle={() => setAreFiltersOpen((open) => !open)} />
          {!isAdding && (
            <Button aria-label="New" onClick={() => setIsAdding(true)} className="size-10 shrink-0 px-0!">
              <Plus className="size-4" />
            </Button>
          )}
        </div>
        {areFiltersOpen && <div className="animate-enter mt-2 grid grid-cols-2 gap-2">{filters}</div>}
      </div>
      {shown.length > 0 && (
        <div className="mb-3 hidden flex-wrap items-center gap-3 px-2 lg:flex">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={isAllChosen} onChange={() => setChosen(isAllChosen ? new Set() : new Set(shown.map((document) => document.key)))} className="size-4 accent-black" /> Select All
          </label>
          {toPublish.length > 0 && (
            <ConfirmButton disabled={isBusy} question={`Publish ${plural(toPublish.length)}?`} detail="They go live on the website within about a minute." confirmLabel="Publish" onConfirm={() => run("publish", toPublish)}>
              Publish {toPublish.length}
            </ConfirmButton>
          )}
          {toTakeOff.length > 0 && (
            <ConfirmButton disabled={isBusy} question={`Take ${plural(toTakeOff.length)} off the website?`} detail="You can publish them again." confirmLabel="Take Off" onConfirm={() => run("unpublish", toTakeOff)}>
              Take Off {toTakeOff.length}
            </ConfirmButton>
          )}
          {picked.length > 0 && (
            <ConfirmButton disabled={isBusy} question={`Delete ${plural(picked.length)}?`} detail="The manager or the MD can restore them." confirmLabel="Delete" onConfirm={() => run("delete", picked)}>
              Delete {picked.length}
            </ConfirmButton>
          )}
        </div>
      )}
      <DataTable
        rememberPageAs={`cms:${collection}`}
        rows={shown}
        columns={columns}
        rowKey={(document) => document.key}
        onRowClick={open}
        minWidth={560}
        emptyText={documents.length === 0 ? "Nothing here yet" : "Nothing matches"}
        // Phone and tablet (as the CRM): the name and its state; a tap opens when it changed and the Edit button.
        mobileCard={(document) => (
          <>
            <span className="block truncate text-sm font-semibold max-lg:line-clamp-2 max-lg:whitespace-normal max-lg:wrap-break-word">{document.title}</span>
            <span className="mt-0.5 block"><StatusPill status={document.status} /></span>
          </>
        )}
        phoneDetails={(document) => ({
          facts: [
            ["Status", <StatusPill key="status" status={document.status} />],
            ["Changed", formatWhen(document.updated_at)],
          ],
          actions: <PhoneAction icon={Pencil} label="Edit" href={`/content/${collection}/${document.key}`} />,
        })}
      />
    </>
  );
}
