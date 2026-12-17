"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { canRestore } from "@/config/roles";
import { type DeletedDocument, authorLabel, restoreDocument, useCollections, useDeletedDocument, useDeletedDocuments } from "@/lib/api/cms";
import { useSession } from "@/store/session";
import { Button, ErrorState, LoadingState, PageHeader, enterDelay } from "@/components/ui";
import { formatWhen } from "@/lib/format";

/** A stored value as text: a list or an object as compact JSON. */
const shown = (value: unknown) => (value === null || value === undefined || value === "" ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value));

/** #199 (17 Dec): the deleted document in full: its last content (English) and every version, newest first. */
function DocumentDetails({ item, onClose }: { item: DeletedDocument; onClose: () => void }) {
  const { data: detail, error } = useDeletedDocument(item);
  const latest = (detail?.versions[0]?.data as { en?: Record<string, unknown> } | undefined)?.en ?? {};
  return (
    <div className="animate-enter mb-4 space-y-4 rounded-3xl border border-neutral-200 bg-white/60 p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold">
          {item.key} <span className="font-normal text-neutral-400">· {item.collection}</span>
        </p>
        <button type="button" onClick={onClose} className="press rounded-full px-3 py-1 text-xs text-neutral-500 hover:bg-black/5 hover:text-black">
          Close
        </button>
      </div>
      {error && !detail ? (
        <p className="text-sm">{error.message}</p>
      ) : !detail ? (
        <div className="h-12 animate-pulse rounded-2xl bg-neutral-100" />
      ) : (
        <>
          <details className="rounded-2xl bg-black/[0.03] px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">What it said last (English, {Object.keys(latest).length} fields)</summary>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-[12rem_1fr]">
              {Object.entries(latest).map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-neutral-500">{key}</dt>
                  <dd className="break-words">{shown(value)}</dd>
                </div>
              ))}
            </dl>
          </details>
          <ol className="divide-y divide-dashed divide-neutral-200 text-sm">
            {detail.versions.map((version) => (
              <li key={version.number} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">v{version.number}</span> · {version.status} · saved by {authorLabel(version.author, version.author_name)}
                  {version.published_at && ` · published by ${authorLabel(version.published_by, version.published_by_name)}`}
                  {version.note && <span className="text-neutral-500"> · “{version.note}”</span>}
                </span>
                <span className="text-xs text-neutral-500">{formatWhen(version.published_at ?? version.saved_at)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

/** 4 Dec, manager / MD: every deleted document (newest first), who deleted it, when and why; Restore brings it back as a draft. */
export function DeletedDocuments() {
  const { role } = useSession();
  const canSee = canRestore(role);
  const { data: items, error } = useDeletedDocuments(canSee);
  const { data: collections } = useCollections();
  const typeTitle = (item: DeletedDocument) => collections?.find((collection) => collection.name === item.collection)?.title ?? item.collection;
  // #199: one document opened in full
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openItem = items?.find((item) => `${item.collection}:${item.key}` === openKey) ?? null;

  if (!canSee) return <ErrorState message="Only the manager or the MD sees deleted items" />;
  if (error && !items) return <ErrorState message={error.message} />;
  if (!items) return <LoadingState />;

  return (
    <>
      <PageHeader title="Deleted items" subtitle={items.length ? `${items.length} deleted · restored items come back as drafts` : undefined} />
      {openItem && <DocumentDetails item={openItem} onClose={() => setOpenKey(null)} />}
      <ul className="animate-enter panel divide-y divide-dashed divide-neutral-200 px-3 py-2">
        {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-neutral-400">Nothing has been deleted</li>}
        {items.map((item, index) => (
          <li key={`${item.collection}:${item.key}`} className="animate-enter flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3.5" style={enterDelay(index)}>
            <span className="min-w-0 flex-1 basis-56">
              <span className="block truncate text-sm font-medium">
                {item.key} <span className="font-normal text-neutral-400">· {typeTitle(item)}</span>
              </span>
              <span className="block text-xs text-neutral-500">
                Deleted {formatWhen(item.deleted_at)} by {authorLabel(item.deleted_by, item.deleted_by_name)}
                {item.delete_reason && ` · “${item.delete_reason}”`}
              </span>
            </span>
            <Button variant="secondary" className="h-9 px-4 text-xs" onClick={() => setOpenKey(`${item.collection}:${item.key}`)}>
              Details
            </Button>
            <Button variant="secondary" className="h-9 px-4 text-xs" onClick={() => void restoreDocument(item)}>
              <RotateCcw className="size-3.5" /> Restore
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
