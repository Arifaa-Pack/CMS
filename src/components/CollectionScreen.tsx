"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Plus, Send, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type BulkAction, type DocumentSummary, authorLabel, runOnMany, saveOrder, useCollections, useDocuments } from "@/lib/api/cms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button, ErrorState, LoadingState, PageHeader, StatusPill } from "@/components/ui";
import { FormCard, TextInput } from "@/components/forms";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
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

type StatusFilter = "" | "WAITING" | "CHANGED" | "NEVER" | "NO_ARABIC";
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "", label: "All" },
  { value: "WAITING", label: "Not published" },
  // 19 Dec walk-through (CMS): live, with edits nobody published yet (e.g. the ERP import's packing drafts)
  { value: "CHANGED", label: "Has unpublished changes" },
  // #355: a text with no Arabic yet (the website shows the English there)
  { value: "NO_ARABIC", label: "Missing Arabic" },
  // #173 (16 Dec): the drafts nobody published yet, e.g. the ERP items the CRM sent as new products
  { value: "NEVER", label: "Never published" },
];

/** Team review (19 Dec): lists sort by the website's order (default), name, last change or status. */
type SortBy = "" | "NAME" | "CHANGED" | "STATUS";
const SORTS: { value: SortBy; label: string }[] = [
  { value: "", label: "Website order" },
  { value: "NAME", label: "Name" },
  { value: "CHANGED", label: "Last changed" },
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

/** #355 (19 Dec): the document's first picture, if it has one. */
/** The first picture; an empty tile when there is none or it doesn't load (the imported products point at the
 * new website's images, which www.arifapack.com serves only once the new site is live). */
function Thumbnail({ document }: { document: DocumentSummary }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!document.thumbnail || failed === document.thumbnail) return <span className="size-10 shrink-0 rounded-xl bg-neutral-100" aria-hidden />;
  const src = document.thumbnail;
  // eslint-disable-next-line @next/next/no-img-element -- a small preview from the media library or an outside link
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className="size-10 shrink-0 rounded-xl bg-neutral-100 object-cover" />;
}

/**
 * 19 Dec walk-through (CMS, P1): 78 products are mostly "Aluminium Container & Lid"; the backend's title now carries the
 * reference and size ("Aluminium Container & Lid (8325, 500 ml)"), the web address name sits under it, with the first
 * picture; who changed it last and a missing Arabic show beside the status.
 */
const COLUMNS: Column<DocumentSummary>[] = [
  {
    label: "Name",
    cell: (document) => (
      <span className="flex min-w-0 items-center gap-3">
        <Thumbnail document={document} />
        <span className="min-w-0">
          <span className="block truncate">{document.title}</span>
          <span className="block truncate text-xs font-normal text-neutral-500">{document.key}</span>
        </span>
      </span>
    ),
    width: "46%",
  },
  {
    label: "Status",
    cell: (document) => (
      <span className="flex flex-wrap items-center gap-1.5">
        <StatusPill status={document.status} />
        {document.missing_arabic && <span className="rounded-full bg-black/5 px-2 py-0.5 text-[11px] font-medium text-neutral-600">No Arabic</span>}
      </span>
    ),
    width: "24%",
  },
  { label: "Changed", cell: (document) => formatWhen(document.updated_at), sub: (document) => (document.updated_by ? `by ${authorLabel(document.updated_by)}` : undefined), width: "24%" },
];

/** A new document needs its key: the short name in its address (e.g. ac-8325), lower case, never changed later. */
function NewDocument({ collection, existing, onCancel }: { collection: string; existing: string[]; onCancel: () => void }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const isTaken = existing.includes(key);
  return (
    <FormCard title="New" submitLabel="Create" canSubmit={KEY_PATTERN.test(key) && !isTaken} onCancel={onCancel} onSubmit={() => router.push(`/content/${collection}/${key}`)}>
      <TextInput label="Web address name" autoFocus placeholder="e.g. foil-container-8325" value={key} onChange={(event) => setKey(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className="max-w-sm" />
      <p className="px-1 text-xs text-neutral-500">{isTaken ? "This name is already used" : "Lower-case letters, numbers and dashes. It can't be changed later."}</p>
    </FormCard>
  );
}

/** #355 (19 Dec): the website's display order, moved item by item and saved in one call (no draft is made). */
function OrderEditor({ collection, documents, onClose }: { collection: string; documents: DocumentSummary[]; onClose: () => void }) {
  const [keys, setKeys] = useState(() => documents.map((document) => document.key));
  const [isSaving, setIsSaving] = useState(false);
  const titleOf = (key: string) => documents.find((document) => document.key === key)?.title ?? key;
  const move = (from: number, to: number) =>
    setKeys((current) => {
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  const isChanged = keys.some((key, index) => key !== documents[index]?.key);
  return (
    <FormCard
      title="Website order"
      submitLabel={isSaving ? "Saving…" : "Save order"}
      canSubmit={isChanged && !isSaving}
      onCancel={onClose}
      onSubmit={() => (setIsSaving(true), void saveOrder(collection, keys).then((saved) => (setIsSaving(false), saved !== undefined && onClose())))}
    >
      <p className="px-1 text-xs text-neutral-500">The website lists these in this order. Publishing isn’t needed.</p>
      <ol className="max-h-[60vh] divide-y divide-dashed divide-neutral-200 overflow-y-auto">
        {keys.map((key, index) => (
          <li key={key} className="flex items-center justify-between gap-2 py-1.5 text-sm">
            <span className="min-w-0 truncate">
              <span className="mr-2 text-neutral-400 tabular-nums">{index + 1}</span>
              {titleOf(key)}
            </span>
            <span className="flex shrink-0 gap-1">
              <button type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move ${titleOf(key)} up`} className="press grid size-8 place-items-center rounded-full hover-white disabled:opacity-30">
                <ArrowUp className="size-3.5" />
              </button>
              <button type="button" disabled={index === keys.length - 1} onClick={() => move(index, index + 1)} aria-label={`Move ${titleOf(key)} down`} className="press grid size-8 place-items-center rounded-full hover-white disabled:opacity-30">
                <ArrowDown className="size-3.5" />
              </button>
            </span>
          </li>
        ))}
      </ol>
    </FormCard>
  );
}

/** The documents of one content type, in display order, with their state. A one-document type opens straight away. */
export function CollectionScreen({ collection }: { collection: string }) {
  const router = useRouter();
  const { data: collections } = useCollections();
  const { data: documents, error } = useDocuments(collection);
  const [isAdding, setIsAdding] = useState(false);
  const [isOrdering, setIsOrdering] = useState(false);
  // Kept in this tab, so back from an item finds the list as it was.
  const [search, setSearch] = useStoredState(`cms:search:${collection}`, "", "session");
  const [status, setStatus] = useStoredState<StatusFilter>(`cms:status:${collection}`, "", "session");
  const [sortBy, setSortBy] = useStoredState<SortBy>(`cms:sort:${collection}`, "");
  // Team review (19 Dec): ticked items, to publish, take off or delete many at once (e.g. the ERP import's new drafts).
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [isBusy, setIsBusy] = useState(false);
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
      (status !== "CHANGED" || document.status === "changed") &&
      (status !== "NEVER" || document.published_version === null) &&
      (status !== "NO_ARABIC" || Boolean(document.missing_arabic)) &&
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
      width: "6%",
    },
    ...COLUMNS,
  ];

  return (
    <>
      <PageHeader title={info.title} subtitle={PAGE_LINES[collection]}>
        {!isOrdering && documents.length > 1 && (
          <Button variant="secondary" onClick={() => (setIsOrdering(true), setIsAdding(false))}>
            <ArrowUpDown className="size-4" /> Change order
          </Button>
        )}
        {!isAdding && (
          <Button onClick={() => (setIsAdding(true), setIsOrdering(false))}>
            <Plus className="size-4" /> New
          </Button>
        )}
      </PageHeader>
      {isOrdering && (
        <div className="mb-4">
          <OrderEditor collection={collection} documents={documents} onClose={() => setIsOrdering(false)} />
        </div>
      )}
      {isAdding && (
        <div className="mb-4">
          <NewDocument collection={collection} existing={documents.map((document) => document.key)} onCancel={() => setIsAdding(false)} />
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <Dropdown
          label="Status"
          value={status}
          options={STATUS_FILTERS}
          onChange={(next) => setStatus(next as StatusFilter)}
          className={`glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white ${status ? "text-black" : "text-neutral-600"}`}
        />
        <Dropdown
          label="Sort"
          value={sortBy}
          options={SORTS}
          onChange={(next) => setSortBy(next as SortBy)}
          className={`glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white ${sortBy ? "text-black" : "text-neutral-600"}`}
        />
      </div>
      {shown.length > 0 && (
        <div className="mb-3 hidden flex-wrap items-center gap-3 px-2 lg:flex">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={isAllChosen} onChange={() => setChosen(isAllChosen ? new Set() : new Set(shown.map((document) => document.key)))} className="size-4 accent-black" /> Select all
          </label>
          {toPublish.length > 0 && (
            <ConfirmButton disabled={isBusy} question={`Publish ${plural(toPublish.length)}?`} detail="They go live on the website within about a minute." confirmLabel="Publish" onConfirm={() => run("publish", toPublish)}>
              <Send className="size-4" /> Publish {toPublish.length}
            </ConfirmButton>
          )}
          {toTakeOff.length > 0 && (
            <ConfirmButton disabled={isBusy} question={`Take ${plural(toTakeOff.length)} off the website?`} detail="You can publish them again." confirmLabel="Take off" onConfirm={() => run("unpublish", toTakeOff)}>
              <Undo2 className="size-4" /> Take off {toTakeOff.length}
            </ConfirmButton>
          )}
          {picked.length > 0 && (
            <ConfirmButton disabled={isBusy} question={`Delete ${plural(picked.length)}?`} detail="The manager or the MD can restore them." confirmLabel="Delete" onConfirm={() => run("delete", picked)}>
              <Trash2 className="size-4" /> Delete {picked.length}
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
        mobileCard={(document) => (
          <span className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-3">
              <Thumbnail document={document} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{document.title}</span>
                <span className="block truncate text-xs text-neutral-500">
                  {formatWhen(document.updated_at)}
                  {document.updated_by ? ` · ${authorLabel(document.updated_by)}` : ""}
                </span>
              </span>
            </span>
            <StatusPill status={document.status} />
          </span>
        )}
      />
    </>
  );
}
