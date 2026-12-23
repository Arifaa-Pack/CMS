"use client";

import { FileText, RotateCcw } from "lucide-react";
import { type ReactNode, useState } from "react";
import { canRestore } from "@/config/roles";
import { type DeletedDocument, authorLabel, restoreDocument, useCollections, useDeletedDocument, useDeletedDocuments } from "@/lib/api/cms";
import { useSession } from "@/store/session";
import { Button, DetailList, ErrorState, LoadingState, PageHeader, StatusPill } from "@/components/ui";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { FiltersButton } from "@/components/FiltersButton";
import { PhoneAction } from "@/components/PhoneAccordion";
import { formatWhen } from "@/lib/format";
import { humanize, labelOf } from "@/components/editor/fieldRules";
import { useStoredState } from "@/hooks/useRemembered";

import { InlineLoading } from "@/components/PageSpinner";
/** A stored value in words: text as it is, a switch as Yes / No, a list of words joined, anything bigger as a count. */
function readable(value: unknown): ReactNode {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value)) return value.every((item) => typeof item === "string") ? value.join(", ") : `${value.length} ${value.length === 1 ? "item" : "items"}`;
  return "asset_id" in value || "url" in value ? "File" : `${Object.keys(value).length} fields`;
}

/** #199 (17 Dec): the deleted document in full: its last content (English) as labelled fields, and every version. */
function DocumentDetails({ item }: { item: DeletedDocument }) {
  const { data: detail, error } = useDeletedDocument(item);
  if (error && !detail) return <p className="text-sm">{error.message}</p>;
  if (!detail) return <InlineLoading />;
  const latest = (detail.versions[0]?.data as { en?: Record<string, unknown> } | undefined)?.en ?? {};
  return (
    <div className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-3">
      <DetailList items={Object.entries(latest).map(([key, value]) => [labelOf(key), readable(value)])} />
      <ol className="divide-y divide-dashed divide-neutral-200 px-4 text-sm">
        {detail.versions.map((version) => (
          <li key={version.number} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">Version {version.number}</span> <StatusPill status={version.status} />
              <span className="text-neutral-500">by {authorLabel(version.published_at ? version.published_by : version.author, version.published_at ? version.published_by_name : version.author_name)}</span>
            </span>
            <span className="text-xs text-neutral-500">{formatWhen(version.published_at ?? version.saved_at)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const keyOf = (item: DeletedDocument) => `${item.collection}:${item.key}`;

/** 4 Dec, manager / MD: every deleted document (newest first), who deleted it, when and why; Restore brings it back as a draft. */
export function DeletedDocuments() {
  const { role } = useSession();
  const canSee = canRestore(role);
  const { data: items, error } = useDeletedDocuments(canSee);
  const { data: collections } = useCollections();
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Kept in this tab, so the list is as it was when you come back.
  const [search, setSearch] = useStoredState("cms:search:deleted", "", "session");
  const [type, setType] = useStoredState("cms:type:deleted", "", "session");
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const typeTitle = (name: string) => collections?.find((collection) => collection.name === name)?.title ?? humanize(name);

  if (!canSee) return <ErrorState message="Only the manager or the MD sees deleted items" />;
  if (error && !items) return <ErrorState message={error.message} />;
  if (!items) return <LoadingState />;
  const needle = search.trim().toLowerCase();
  const shown = items.filter((item) => (!type || item.collection === type) && (!needle || `${item.key} ${item.delete_reason ?? ""}`.toLowerCase().includes(needle)));
  const types = [...new Set(items.map((item) => item.collection))];
  const columns: Column<DeletedDocument>[] = [
    { label: "Name", cell: (item) => item.key, sub: (item) => typeTitle(item.collection), width: "34%" },
    { label: "Deleted", cell: (item) => formatWhen(item.deleted_at), sub: (item) => authorLabel(item.deleted_by, item.deleted_by_name), width: "22%" },
    { label: "Reason", cell: (item) => item.delete_reason ?? "—", width: "26%" },
    {
      label: "Restore",
      cell: (item) => (
        <Button variant="secondary" onClick={(event) => (event.stopPropagation(), void restoreDocument(item))}>
          Restore
        </Button>
      ),
      width: "18%",
      alignRight: true,
    },
  ];

  const typePicker = (
    <Dropdown
      label="Type"
      value={type}
      options={[{ value: "", label: "All Types" }, ...types.map((name) => ({ value: name, label: typeTitle(name) }))]}
      onChange={setType}
      className={`glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white max-lg:w-full ${type ? "text-black" : "text-neutral-600"}`}
    />
  );
  const toggleDetails = (item: DeletedDocument) => setOpenKey((current) => (current === keyOf(item) ? null : keyOf(item)));

  return (
    <>
      <PageHeader title="Deleted Items" subtitle="Restore brings an item back as a draft." />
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
          <FiltersButton isOpen={areFiltersOpen} count={type ? 1 : 0} onToggle={() => setAreFiltersOpen((open) => !open)} />
        </div>
        {areFiltersOpen && <div className="animate-enter mt-2">{typePicker}</div>}
      </div>
      <DataTable
        rememberPageAs="cms:deleted"
        rows={shown}
        columns={columns}
        rowKey={keyOf}
        activeKey={openKey}
        onRowClick={toggleDetails}
        emptyText={items.length === 0 ? "Nothing has been deleted" : "Nothing matches"}
        expanded={(item) => <DocumentDetails item={item} />}
        // Phone and tablet (as the CRM): the name and its type; opened, who deleted it, when and why, Restore and Details.
        mobileCard={(item) => (
          <>
            <span className="block truncate text-sm font-semibold max-lg:line-clamp-2 max-lg:whitespace-normal max-lg:wrap-break-word">{item.key}</span>
            <span className="mt-0.5 block truncate text-xs text-neutral-600">{typeTitle(item.collection)}</span>
          </>
        )}
        phoneDetails={(item) => ({
          facts: [
            ["Deleted by", authorLabel(item.deleted_by, item.deleted_by_name)],
            ["When", formatWhen(item.deleted_at)],
            ["Reason", item.delete_reason ?? "—"],
          ],
          actions: (
            <>
              <PhoneAction icon={RotateCcw} label="Restore" onClick={() => void restoreDocument(item)} />
              <PhoneAction icon={FileText} label="Details" onClick={() => toggleDetails(item)} />
            </>
          ),
        })}
      />
    </>
  );
}
