"use client";

import { ArrowLeft, Eye, History, Languages, RotateCcw, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  type DocumentOut, type LocalizedData, authorLabel, discardDraft, isCrmDraft, isErpDraft, publishDocument, restoreVersion, saveDraft, startPreview, unpublishDocument, useCollections, useDocument, useVersions,
} from "@/lib/api/cms";
import { DeleteDocument } from "@/components/editor/DeleteDocument";
import { showToast } from "@/components/Toaster";
import { Button, ErrorState, LoadingState, SegmentedControl, StatusPill } from "@/components/ui";
import { Fields, type JsonSchema, type Lang, prune } from "@/components/editor/SchemaForm";
import { formatWhen } from "@/lib/format";

const LANGUAGES = [
  { id: "en", label: "English", icon: Languages },
  { id: "ar", label: "العربية" },
] as const;
/** The name an editor knows a document by (its English title, name or question), else its key. */
const titleOf = (english: Record<string, unknown> | undefined, fallback: string) => String(english?.title ?? english?.name ?? english?.question ?? english?.company_name ?? fallback);
const statusOf = (doc: DocumentOut) => (doc.draft && doc.published ? "changed" : doc.published ? "published" : "draft");

/** An action that can't be taken back in one click: what it does, and its button. */
interface Confirmation {
  text: string;
  label: string;
  run: () => Promise<unknown>;
}

/**
 * While there are unsaved changes: a click on a link in the CMS is held (caught before Next.js handles it) and the
 * CMS's own dialog asks first. A reload or closing the tab can only use the browser's box (browsers allow no other).
 */
function useLeaveWarning(isChanged: boolean) {
  const router = useRouter();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!isChanged) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank") return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(link.getAttribute("href"));
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [isChanged]);
  return { leaveTo, stay: () => setLeaveTo(null), leave: () => leaveTo && router.push(leaveTo) };
}

/** The CMS's own "leave without saving?" dialog, in the middle of the screen (the link may be in the menu). On the page's
 * body, because an animated parent would otherwise pin a fixed layer to itself. */
function LeaveDialog({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onStay();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStay]);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onStay}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="leave-title" className="animate-enter panel w-full max-w-sm p-5" onClick={(event) => event.stopPropagation()}>
        <h2 id="leave-title" className="text-lg font-medium tracking-tight">Leave without saving?</h2>
        <p className="mt-1 text-sm text-neutral-500">Your changes will be lost.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" autoFocus onClick={onStay}>
            Stay
          </Button>
          <Button onClick={onLeave}>Leave</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Every version, newest first; an earlier one can be copied into the draft and published again. */
function Versions({ collection, docKey, hasDraft, onConfirm }: { collection: string; docKey: string; hasDraft: boolean; onConfirm: (confirmation: Confirmation) => void }) {
  const { data: versions } = useVersions(collection, docKey);
  // Restoring replaces the current draft, so that case asks first.
  const restore = (number: number) => {
    const run = () => restoreVersion(collection, docKey, number);
    if (hasDraft) onConfirm({ text: `Restore version ${number}? It replaces the current draft.`, label: "Yes, restore", run });
    else void run();
  };
  if (!versions) return <div className="h-16 animate-pulse rounded-2xl bg-neutral-100" />;
  return (
    <ul className="divide-y divide-dashed divide-neutral-200">
      {versions.map((version) => (
        <li key={`${version.number}-${version.status}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <span>
            <span className="font-medium">Version {version.number}</span> <StatusPill status={version.status} />
            <span className="block text-xs text-neutral-500">
              {version.status === "draft"
                ? `Saved ${formatWhen(version.saved_at)} by ${authorLabel(version.author, version.author_name)}`
                : `Published ${formatWhen(version.published_at)} by ${version.published_by ? authorLabel(version.published_by, version.published_by_name) : authorLabel(version.author, version.author_name)}`}
              {version.note && ` · “${version.note}”`}
            </span>
          </span>
          {version.status !== "draft" && (
            <button onClick={() => restore(version.number)} className="press flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium hover:bg-black/5">
              <RotateCcw className="size-3.5" /> Restore into draft
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The form for one document, started from its draft (or the live version, or empty for a new one). */
function EditorForm({ collection, docKey, schema, doc, isNew, isSingle }: { collection: string; docKey: string; schema: JsonSchema; doc: DocumentOut | null; isNew: boolean; isSingle: boolean }) {
  const router = useRouter();
  const start = (doc?.draft ?? doc?.published)?.data as LocalizedData | undefined;
  const [data, setData] = useState<LocalizedData>(() => structuredClone(start ?? { en: {}, ar: {} }));
  // Position in the content list and on the website (sort_order); left as it is unless the editor changes it.
  const [sortOrder, setSortOrder] = useState(doc?.sort_order ?? 0);
  const [lang, setLang] = useState<Lang>("en");
  const [note, setNote] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const baseline = JSON.stringify(start ?? { en: {}, ar: {} });
  const isOrderChanged = !isSingle && sortOrder !== (doc?.sort_order ?? 0);
  const isChanged = JSON.stringify(data) !== baseline || isOrderChanged;
  const english = data.en ?? {};
  // A draft may be unfinished, but a required English field (marked *) must be filled before it goes live.
  const isBlank = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);
  const missing = (schema.required ?? []).filter((field) => isBlank(english[field])).map((field) => schema.properties?.[field]?.title ?? field);
  const leaveWarning = useLeaveWarning(isChanged);

  const busy = async <T,>(work: () => Promise<T>) => {
    setIsBusy(true);
    try {
      return await work();
    } finally {
      setIsBusy(false);
    }
  };
  const save = () => saveDraft(collection, docKey, { en: (prune(data.en) ?? {}) as Record<string, unknown>, ar: (prune(data.ar) ?? {}) as Record<string, unknown> }, doc?.draft?.revision ?? null, isSingle ? undefined : sortOrder);
  /** Unsaved edits are saved first, so what goes live is what is on screen. */
  const publish = () =>
    busy(async () => {
      if (isChanged && !(await save())) return;
      if (await publishDocument(collection, docKey, note)) setNote("");
    });
  const preview = () =>
    busy(async () => {
      if (isChanged && !(await save())) return;
      const token = await startPreview(collection, docKey, lang);
      if (token?.url) window.open(token.url, "_blank", "noopener");
      else if (token) showToast(`The website address isn't set on the backend yet, so there's no page to preview${token.path ? ` (it would open ${token.path})` : ""}`);
    });
  const discard = () =>
    busy(async () => {
      if (!(await discardDraft(collection, docKey))) return;
      if (!doc?.published) router.push(`/content/${collection}`);
    });

  // Preview and the publish note: in the sticky bar on a computer; on a phone in a row of their own that scrolls away.
  const extras = (
    <>
      <Button variant="secondary" disabled={isBusy} onClick={() => void preview()}>
        <Eye className="size-4" /> Preview
      </Button>
      <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note (optional)" aria-label="Publish note" maxLength={500} className="glass h-10 w-44 min-w-0 flex-1 rounded-full px-4 text-sm shadow-sm outline-none placeholder:text-neutral-400 focus:bg-white md:flex-none" />
    </>
  );

  return (
    <>
      <div className="mb-2 flex items-center gap-2 md:hidden">{extras}</div>
      {/* Solid backdrop so the form never shows through while it scrolls underneath. */}
      <div className="animate-enter panel sticky top-2 z-20 mb-5 flex flex-wrap items-center gap-2 rounded-full! p-2">
        <SegmentedControl options={LANGUAGES} value={lang} onChange={setLang} label="Language" />
        <span className="flex-1" />
        {isChanged && <span className="hidden text-xs font-medium text-neutral-500 md:inline">Unsaved changes</span>}
        <Button variant="secondary" className="max-md:px-4" disabled={!isChanged || isBusy} onClick={() => void busy(save)}>
          {/* The button's gap already spaces the two words. */}
          Save<span className="-ml-1 max-md:hidden">draft</span>
        </Button>
        <div className="hidden items-center gap-2 md:flex">{extras}</div>
        <Button className="max-md:px-4" disabled={isBusy || missing.length > 0 || (!isChanged && !doc?.draft)} onClick={() => void publish()}>
          <Send className="size-4 max-md:hidden" /> Publish
        </Button>
      </div>
      {missing.length > 0 && <p className="mb-3 px-1 text-sm font-medium">Fill in before publishing (English): {missing.join(", ")}</p>}

      <p className="mb-3 px-1 text-xs text-neutral-500">
        {lang === "ar" ? "Translate the text here. An empty field shows the English text on the Arabic page; codes, numbers and media are shared. " : ""}
        No prices in content: prices only reach a buyer inside an approved quotation (percentages are fine).
      </p>
      <section className="animate-enter panel p-5 md:p-6">
        {/* The name is the page title above, so the card only holds the list position. */}
        {!isSingle && (
          <div className="mb-5 flex justify-end">
            <label className="flex items-center gap-2 text-xs text-neutral-500">
              Order in lists
              <input type="number" min={0} step={1} value={sortOrder} onChange={(event) => setSortOrder(Number(event.target.value) || 0)} className="glass h-9 w-20 rounded-full px-3 text-sm shadow-sm outline-none focus:bg-white" />
            </label>
          </div>
        )}
        <Fields schema={schema} value={data[lang]} english={english} ctx={{ root: schema, lang, collection }} onChange={(next) => setData((current) => ({ ...current, [lang]: next as Record<string, unknown> }))} />
      </section>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setShowVersions((open) => !open)} disabled={isNew}>
          <History className="size-4" /> Versions
        </Button>
        {doc?.draft && (
          <Button variant="secondary" disabled={isBusy} onClick={() => setConfirmation({ text: doc.published ? "Discard the draft? The live version stays on the website." : "Discard the draft? This item has never been published, so its content is lost.", label: "Yes, discard", run: discard })}>
            <Trash2 className="size-4" /> Discard draft
          </Button>
        )}
        {doc?.published && !isSingle && (
          <Button variant="secondary" disabled={isBusy} onClick={() => setConfirmation({ text: "Take it off the website? Visitors stop seeing it about a minute later; you can publish it again.", label: "Yes, take it off", run: () => busy(() => unpublishDocument(collection, docKey)) })}>
            <Undo2 className="size-4" /> Take off the website
          </Button>
        )}
        {!isNew && !isSingle && <DeleteDocument collection={collection} docKey={docKey} isLive={Boolean(doc?.published)} />}
      </div>
      {confirmation && (
        <div className="animate-enter panel mt-4 flex flex-wrap items-center gap-3 p-4">
          <p className="text-sm font-medium">{confirmation.text}</p>
          <div className="ml-auto flex gap-2">
            <Button disabled={isBusy} onClick={() => void confirmation.run().then(() => setConfirmation(null))}>
              {confirmation.label}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmation(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {leaveWarning.leaveTo && <LeaveDialog onLeave={leaveWarning.leave} onStay={leaveWarning.stay} />}
      {showVersions && (
        <section className="animate-enter panel mt-4 p-5">
          <h2 className="mb-2 text-lg font-medium tracking-tight">Versions</h2>
          <Versions collection={collection} docKey={docKey} hasDraft={Boolean(doc?.draft)} onConfirm={setConfirmation} />
        </section>
      )}
    </>
  );
}

/** One document: draft and live state, the form per language, and its actions. A new key opens an empty draft. */
export function DocumentEditor({ collection, docKey }: { collection: string; docKey: string }) {
  const { data: collections } = useCollections();
  const { data: doc, error } = useDocument(collection, docKey);
  const info = collections?.find((item) => item.name === collection);
  const isNew = error?.status === 404;

  if (error && !isNew) return <ErrorState message={error.message} />;
  if (!collections || (!doc && !isNew)) return <LoadingState />;
  if (!info) return <ErrorState message="This content type doesn't exist" />;

  return (
    <>
      <header className="animate-enter mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          {!info.single && (
            <Link href={`/content/${collection}`} className="group mb-3 inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-black">
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" /> {info.title}
            </Link>
          )}
          <h1 className="text-4xl font-light tracking-tight md:text-5xl">{info.single ? info.title : titleOf((doc?.draft ?? doc?.published)?.data?.en as Record<string, unknown> | undefined, docKey)}</h1>
          {!info.single && <p className="mt-1 text-xs text-neutral-400">/content/{collection}/{docKey}</p>}
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
            {isNew ? "New: not saved yet" : doc && <StatusPill status={statusOf(doc)} />}
            {doc?.published && <span>{formatWhen(doc.published.published_at)} · version {doc.published.number}</span>}
            {doc?.draft && <span>· draft saved {formatWhen(doc.draft.saved_at)} by {authorLabel(doc.draft.author, doc.draft.author_name)}</span>}
          </p>
          {/* 4 Dec: an ERP import in the CRM put the new packing in this draft; the editor checks it and publishes. */}
          {doc?.draft && isErpDraft(doc.draft.author) && <p className="mt-2 inline-block rounded-full bg-black px-3 py-1 text-xs font-medium text-white">New packing from the ERP import: check it and publish</p>}
          {/* #173 / #205 (16 Dec): a new product from the CRM (an ERP item with no website page, or one the manager added) */}
          {doc?.draft && !doc.published && isCrmDraft(doc.draft.author) && <p className="mt-2 inline-block rounded-full bg-black px-3 py-1 text-xs font-medium text-white">New product from the CRM catalogue: check it and publish</p>}
        </div>
      </header>
      {/* A fresh form whenever the stored draft or live version changes (after a save, publish or restore). */}
      <EditorForm key={`${doc?.draft?.revision ?? "-"}:${doc?.published?.number ?? "-"}:${doc?.draft?.number ?? "-"}`} collection={collection} docKey={docKey} schema={info.json_schema as JsonSchema} doc={doc ?? null} isNew={isNew} isSingle={info.single} />
    </>
  );
}
