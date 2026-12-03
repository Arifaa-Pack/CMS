"use client";

import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { type CollectionInfo, collectionHref, useCollections, useDocuments } from "@/lib/api/cms";
import { formatWhen } from "@/lib/format";
import { useSession } from "@/store/session";
import { ErrorState, LoadingState, PageHeader, StatusPill, enterDelay } from "@/components/ui";

/** One content type: how many documents, and how many wait to be published. Compact, two per row on a phone. */
function CollectionCard({ collection, index }: { collection: CollectionInfo; index: number }) {
  const { data: documents } = useDocuments(collection.name);
  const waiting = documents?.filter((document) => document.status !== "published").length ?? 0;
  return (
    <Link href={collectionHref(collection)} className="group animate-enter lift panel flex items-center justify-between gap-3 p-4 sm:p-5" style={enterDelay(index)}>
      <span className="min-w-0">
        <span className="block text-sm leading-snug font-medium tracking-tight sm:truncate sm:text-base">{collection.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
          {documents ? (collection.single ? "One page of settings" : `${documents.length} ${documents.length === 1 ? "item" : "items"}`) : " "}
          {waiting > 0 && <span className="rounded-full bg-black px-2 py-0.5 text-[11px] font-medium text-white">{waiting} not published</span>}
        </span>
      </span>
      <ArrowRight className="hidden size-4 shrink-0 text-neutral-400 transition-transform duration-500 group-hover:translate-x-1 group-hover:text-black sm:block" />
    </Link>
  );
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
        <Link href={collection.single ? collectionHref(collection) : `/content/${collection.name}/${document.key}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2.5 transition-colors hover:bg-black/[0.03]">
          <span className="min-w-0 flex-1 basis-44">
            <span className="block truncate text-sm font-medium">{document.title}</span>
            <span className="block truncate text-xs text-neutral-500">
              {collection.title} · changed {formatWhen(document.updated_at)}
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
  if (error && !collections) return <ErrorState message={error.message} />;
  if (!collections) return <LoadingState />;
  return (
    <>
      {/* "Changes go live about a minute after you publish" is in the bar above, so it isn't repeated here. */}
      <PageHeader title={user ? `Hello, ${user.full_name.split(" ")[0]}` : "Website content"} subtitle="Edit a draft, preview it, then publish." />
      <section className="group animate-enter panel mb-4 p-4 sm:p-5">
        <h2 className="px-3 pb-2 text-lg font-medium tracking-tight">Waiting to publish</h2>
        <ul className="divide-y divide-dashed divide-neutral-200">
          {collections.map((collection) => (
            <WaitingItems key={collection.name} collection={collection} />
          ))}
        </ul>
        {/* Shown only while the list above is empty. */}
        <p className="flex items-center gap-2 px-3 py-2 text-sm text-neutral-400 group-has-[li]:hidden">
          <CircleCheck className="size-4" /> Everything is published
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
