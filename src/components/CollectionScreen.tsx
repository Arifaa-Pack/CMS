"use client";

import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCollections, useDocuments } from "@/lib/api/cms";
import { Button, ErrorState, LoadingState, PageHeader, StatusPill, enterDelay } from "@/components/ui";
import { INPUT } from "@/components/forms";
import { formatWhen } from "@/lib/format";

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}$/;

/** A new document needs its key: the short name in its address (e.g. ac-8325), lower case, never changed later. */
function NewDocument({ collection, existing, onCancel }: { collection: string; existing: string[]; onCancel: () => void }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const isTaken = existing.includes(key);
  const isValid = KEY_PATTERN.test(key) && !isTaken;
  return (
    <form
      className="animate-enter flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (isValid) router.push(`/content/${collection}/${key}`);
      }}
    >
      <label className="block">
        <span className="mb-1.5 block px-1 text-xs text-neutral-500">Short name for the web address (e.g. foil-container-8325)</span>
        <input autoFocus value={key} onChange={(event) => setKey(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className={`${INPUT} w-64`} />
      </label>
      <Button type="submit" disabled={!isValid}>
        Create
      </Button>
      <Button type="button" variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <p className="w-full px-1 text-xs text-neutral-500">{isTaken ? "This short name is already used" : "Lower-case letters, numbers and dashes. It can't be changed later."}</p>
    </form>
  );
}

/** The documents of one content type, in display order, with their state. A one-document type opens straight away. */
export function CollectionScreen({ collection }: { collection: string }) {
  const router = useRouter();
  const { data: collections } = useCollections();
  const { data: documents, error } = useDocuments(collection);
  const [isAdding, setIsAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [isWaitingOnly, setIsWaitingOnly] = useState(false);
  const info = collections?.find((item) => item.name === collection);

  // Site settings and other single types have one document, named after the type.
  useEffect(() => {
    if (info?.single) router.replace(`/content/${collection}/${documents?.[0]?.key ?? collection}`);
  }, [info, documents, collection, router]);

  if (error && !documents) return <ErrorState message={error.message} />;
  // A one-document type is on its way to the editor: never flash its list.
  if (!documents || !collections || info?.single) return <LoadingState />;
  if (!info) return <ErrorState message="This content type doesn't exist" />;
  const waiting = documents.filter((document) => document.status !== "published").length;
  const needle = search.trim().toLowerCase();
  const shown = documents.filter((document) => (!isWaitingOnly || document.status !== "published") && (!needle || `${document.title} ${document.key}`.toLowerCase().includes(needle)));

  return (
    <>
      <PageHeader title={info.title} subtitle={`${documents.length} ${documents.length === 1 ? "item" : "items"}${waiting > 0 ? ` · ${waiting} not published` : ""}`}>
        {!isAdding && (
          <Button onClick={() => setIsAdding(true)}>
            <Plus className="size-4" /> New
          </Button>
        )}
      </PageHeader>
      {isAdding && (
        <div className="mb-4">
          <NewDocument collection={collection} existing={documents.map((document) => document.key)} onCancel={() => setIsAdding(false)} />
        </div>
      )}
      {documents.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title or short name" aria-label="Search title or short name" className={`${INPUT} sm:w-72`} />
          {waiting > 0 && (
            <button type="button" aria-pressed={isWaitingOnly} onClick={() => setIsWaitingOnly((only) => !only)} className={`press h-10 rounded-full px-4 text-sm shadow-sm transition-colors ${isWaitingOnly ? "bg-black font-medium text-white" : "glass text-neutral-600 hover:bg-white"}`}>
              Not published only
            </button>
          )}
        </div>
      )}
      <ul className="animate-enter panel divide-y divide-dashed divide-neutral-200 px-3 py-2">
        {documents.length === 0 && <li className="px-3 py-8 text-center text-sm text-neutral-400">Nothing here yet</li>}
        {documents.length > 0 && shown.length === 0 && <li className="px-3 py-8 text-center text-sm text-neutral-400">Nothing matches</li>}
        {shown.map((document, index) => (
          <li key={document.key} className="animate-enter" style={enterDelay(index)}>
            <Link href={`/content/${collection}/${document.key}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-3.5 transition-colors hover:bg-black/[0.03]">
              <span className="min-w-0 flex-1 basis-44">
                <span className="block truncate text-sm font-medium transition-transform duration-500 group-hover:translate-x-1">{document.title}</span>
                <span className="block truncate text-xs text-neutral-400">
                  {document.key} · changed {formatWhen(document.updated_at)}
                </span>
              </span>
              <StatusPill status={document.status} />
              <ArrowRight className="hidden size-4 shrink-0 text-neutral-300 sm:block transition-transform duration-500 group-hover:translate-x-1 group-hover:text-black" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
