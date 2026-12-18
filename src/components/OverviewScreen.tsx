"use client";

import { ArrowRight, CircleCheck, SearchX } from "lucide-react";
import { useState } from "react";
import { SearchBox } from "@/components/DataTable";
import Link from "next/link";
import { type CollectionInfo, collectionHref, useCollections, useDocuments } from "@/lib/api/cms";
import { formatWhen } from "@/lib/format";
import { useSession } from "@/store/session";
import { CAPS_LABEL, ErrorState, LoadingState, PageHeader, StatusPill, enterDelay } from "@/components/ui";

/** One content type, as a link. Compact, two per row on a phone. */
function CollectionCard({ collection, index }: { collection: CollectionInfo; index: number }) {
  return (
    <Link href={collectionHref(collection)} className="group animate-enter lift panel flex items-center justify-between gap-3 p-4 sm:p-5" style={enterDelay(index)}>
      <span className="min-w-0 text-sm leading-snug font-medium sm:truncate">{collection.title}</span>
      <ArrowRight className="hidden size-4 shrink-0 text-neutral-400 transition-transform duration-500 group-hover:translate-x-1 group-hover:text-black sm:block" />
    </Link>
  );
}

/**
 * Team review (19 Dec): one search across every content type, by name (the same lists as the cards, so no extra call).
 */
function MatchingItems({ collection, needle }: { collection: CollectionInfo; needle: string }) {
  const { data: documents } = useDocuments(collection.name);
  return documents
    ?.filter((document) => `${document.title} ${document.key}`.toLowerCase().includes(needle))
    .map((document) => (
      <li key={`${collection.name}-${document.key}`}>
        <Link href={collection.single ? collectionHref(collection) : `/content/${collection.name}/${document.key}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2.5 transition-colors hover-white">
          <span className="min-w-0 flex-1 basis-44">
            <span className="block truncate text-sm font-medium">{document.title}</span>
            <span className="block truncate text-xs text-neutral-500">{collection.title}</span>
          </span>
          <StatusPill status={document.status} />
        </Link>
      </li>
    ));
}

/**
 * The items of one content type that are not live yet (a first draft, or changes waiting on a published item).
 * It reads the same list as the type's card, so it adds no call to the backend.
 */
function WaitingItems({ collection }: { collection: CollectionInfo }) {
  const { data: documents } = useDocuments(collection.name);
  return documents
    ?.filter((document) => document.status !== "published")
    .map((document) => (
      <li key={`${collection.name}-${document.key}`}>
        <Link href={collection.single ? collectionHref(collection) : `/content/${collection.name}/${document.key}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2.5 transition-colors hover-white">
          <span className="min-w-0 flex-1 basis-44">
            <span className="block truncate text-sm font-medium">{document.title}</span>
            <span className="block truncate text-xs text-neutral-500">
              {collection.title} · {formatWhen(document.updated_at)}
            </span>
          </span>
          <StatusPill status={document.status} />
        </Link>
      </li>
    ));
}

/** The start page: what still waits to be published, then every content type the backend offers. */
export function OverviewScreen() {
  const { user } = useSession();
  const { data: collections, error } = useCollections();
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  if (error && !collections) return <ErrorState message={error.message} />;
  if (!collections) return <LoadingState />;
  return (
    <>
      <PageHeader title={user ? `Hello, ${user.full_name.split(" ")[0]}` : "Website content"} subtitle="Edit a draft, preview it, then publish.">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
      </PageHeader>
      {/* While searching, the results take the place of the waiting list. */}
      <section key={needle ? "search" : "waiting"} className="group animate-enter panel mb-4 p-4 sm:p-5">
        <h2 className={`px-3 pb-3 ${CAPS_LABEL}`}>{needle ? "Results" : "Waiting to publish"}</h2>
        <ul className="divide-y divide-dashed divide-neutral-200">
          {collections.map((collection) => (needle ? <MatchingItems key={collection.name} collection={collection} needle={needle} /> : <WaitingItems key={collection.name} collection={collection} />))}
        </ul>
        {/* Shown only while the list above is empty. */}
        <p className="flex items-center gap-2 px-3 py-2 text-sm text-neutral-400 group-has-[li]:hidden">
          {needle ? <SearchX className="size-4" /> : <CircleCheck className="size-4" />} {needle ? "Nothing matches" : "Everything is published"}
        </p>
      </section>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {collections.map((collection, index) => (
          <CollectionCard key={collection.name} collection={collection} index={index + 1} />
        ))}
      </div>
    </>
  );
}
