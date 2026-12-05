"use client";

import { RotateCcw } from "lucide-react";
import { canRestore } from "@/config/roles";
import { type DeletedDocument, authorLabel, restoreDocument, useCollections, useDeletedDocuments } from "@/lib/api/cms";
import { useSession } from "@/store/session";
import { Button, ErrorState, LoadingState, PageHeader, enterDelay } from "@/components/ui";
import { formatWhen } from "@/lib/format";

/** 4 Dec, manager / MD: every deleted document (newest first), who deleted it, when and why; Restore brings it back as a draft. */
export function DeletedDocuments() {
  const { role } = useSession();
  const canSee = canRestore(role);
  const { data: items, error } = useDeletedDocuments(canSee);
  const { data: collections } = useCollections();
  const typeTitle = (item: DeletedDocument) => collections?.find((collection) => collection.name === item.collection)?.title ?? item.collection;

  if (!canSee) return <ErrorState message="Only the manager or the MD sees deleted items" />;
  if (error && !items) return <ErrorState message={error.message} />;
  if (!items) return <LoadingState />;

  return (
    <>
      <PageHeader title="Deleted items" subtitle={items.length ? `${items.length} deleted · restored items come back as drafts` : undefined} />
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
            <Button variant="secondary" className="h-9 px-4 text-xs" onClick={() => void restoreDocument(item)}>
              <RotateCcw className="size-3.5" /> Restore
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
