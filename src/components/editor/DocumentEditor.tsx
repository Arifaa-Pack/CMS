"use client";

import { ArrowLeft, Eye, History, Languages, RotateCcw, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  type DocumentOut, type LocalizedData, authorLabel, discardDraft, isCrmDraft, isErpDraft, publishDocument, restoreVersion, saveDraft, startPreview, unpublishDocument, useCollections, useDocument, useVersions,
} from "@/lib/api/cms";
import { DeleteDocument } from "@/components/editor/DeleteDocument";
import { showToast } from "@/components/Toaster";
import { Button, ErrorState, LoadingState, Section, SegmentedControl, StatusPill } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmButton";
import { PageTitle } from "@/components/PageTitle";
import { type JsonSchema, type Lang, formatProblems, prune } from "@/components/editor/SchemaForm";
import { canRestore } from "@/config/roles";
import { useSession } from "@/store/session";
import { MAIN_PART, PartCards, PartForm, openPartOf, partQuery, partsOf } from "@/components/editor/EditorParts";
import { TextInput } from "@/components/forms";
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
  detail?: string;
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

/** Every version, newest first; an earlier one can be copied into the draft and published again. */
function Versions({ collection, docKey, hasDraft, onConfirm }: { collection: string; docKey: string; hasDraft: boolean; onConfirm: (confirmation: Confirmation) => void }) {
  const { data: versions } = useVersions(collection, docKey);
  // Restoring replaces the current draft, so that case asks first.
  const restore = (number: number) => {
    const run = () => restoreVersion(collection, docKey, number);
    if (hasDraft) onConfirm({ text: `Restore version ${number}?`, detail: "It replaces the current draft.", label: "Restore", run });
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
            <button onClick={() => restore(version.number)} className="press flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium hover-white">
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
  // Team review (19 Dec): a colour code, path, time or date in the wrong format is fixed before anything is saved.
  const problems = [...new Set([...formatProblems(schema, data.en, schema), ...formatProblems(schema, data.ar, schema)])];
  const leaveWarning = useLeaveWarning(isChanged);
  const { role } = useSession();
  // The document's parts as cards; the address says which part (and item) is open.
  const pathname = usePathname();
  const parts = partsOf(schema, collection, canRestore(role));
  const { part, item } = openPartOf(parts, useSearchParams());
  const isHome = !part || parts.length === 1;
  const go = (partId: string | null, index: number | null = null) => router.push(`${pathname}${partQuery(partId, index)}`);
  const back = () => (item !== null && part ? go(part.id) : parts.length > 1 && go(null));
  // What the content was when this part opened, so Cancel can put it back.
  const partKey = `${part?.id ?? ""}:${item ?? ""}`;
  const [snapshot, setSnapshot] = useState({ key: partKey, data, sortOrder });
  if (snapshot.key !== partKey) setSnapshot({ key: partKey, data, sortOrder });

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

  const saveAndBack = () => void busy(save).then((saved) => saved && back());
  const cancel = () => (setData(snapshot.data), setSortOrder(snapshot.sortOrder), back());

  return (
    <>
      {isHome && (
        <>
          <div className="mb-2 flex items-center gap-2 md:hidden">{extras}</div>
          {/* Solid backdrop so the page never shows through while it scrolls underneath. */}
          <div className="animate-enter panel sticky top-2 z-20 mb-5 flex flex-wrap items-center gap-2 rounded-full! p-2">
            {!part && <SegmentedControl options={LANGUAGES} value={lang} onChange={setLang} label="Language" />}
            <span className="flex-1" />
            {isChanged && <span className="hidden text-xs font-medium text-neutral-500 md:inline">Unsaved changes</span>}
            <div className="hidden items-center gap-2 md:flex">{extras}</div>
            <Button className="max-md:px-4" disabled={isBusy || missing.length > 0 || problems.length > 0 || (!isChanged && !doc?.draft)} onClick={() => void publish()}>
              <Send className="size-4 max-md:hidden" /> Publish
            </Button>
          </div>
          {missing.length > 0 && <p className="mb-3 px-1 text-sm font-medium">Fill in before publishing: {missing.join(", ")}</p>}
          {problems.length > 0 && <p className="mb-3 px-1 text-sm font-medium">Fix the format: {problems.join(", ")}</p>}
        </>
      )}
      {part ? (
        <PartForm
          part={part}
          item={item}
          root={schema}
          collection={collection}
          lang={lang}
          onLang={setLang}
          data={data[lang] ?? {}}
          english={english}
          onChange={(next) => setData((current) => ({ ...current, [lang]: next }))}
          onSave={saveAndBack}
          onCancel={cancel}
          onOpenItem={(index) => go(part.id, index)}
          canSave={isChanged && !isBusy && problems.length === 0}
          extra={!isSingle && part.id === MAIN_PART && <TextInput label="Order in lists" type="number" min={0} step={1} value={sortOrder} onChange={(event) => setSortOrder(Number(event.target.value) || 0)} className="max-w-40" />}
        />
      ) : (
        <PartCards parts={parts} english={english} root={schema} onOpen={(partId) => go(partId)} />
      )}

      {isHome && (
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setShowVersions((open) => !open)} disabled={isNew}>
          <History className="size-4" /> Versions
        </Button>
        {doc?.draft && (
          <Button variant="secondary" disabled={isBusy} onClick={() => setConfirmation({ text: "Discard the draft?", detail: doc.published ? "The live version stays on the website." : "It was never published, so its content is lost.", label: "Discard", run: discard })}>
            <Trash2 className="size-4" /> Discard draft
          </Button>
        )}
        {doc?.published && !isSingle && (
          <Button variant="secondary" disabled={isBusy} onClick={() => setConfirmation({ text: "Take it off the website?", detail: "You can publish it again.", label: "Take off", run: () => busy(() => unpublishDocument(collection, docKey)) })}>
            <Undo2 className="size-4" /> Take off the website
          </Button>
        )}
        {!isNew && !isSingle && <DeleteDocument collection={collection} docKey={docKey} isLive={Boolean(doc?.published)} />}
      </div>
      )}
      {confirmation && <ConfirmDialog question={confirmation.text} detail={confirmation.detail} confirmLabel={confirmation.label} onConfirm={() => void confirmation.run().then(() => setConfirmation(null))} onCancel={() => setConfirmation(null)} />}
      {leaveWarning.leaveTo && <ConfirmDialog question="Leave without saving?" detail="Your changes will be lost." confirmLabel="Leave" onConfirm={leaveWarning.leave} onCancel={leaveWarning.stay} />}
      {isHome && showVersions && (
        <div className="mt-4">
          <Section title="Versions">
            <Versions collection={collection} docKey={docKey} hasDraft={Boolean(doc?.draft)} onConfirm={setConfirmation} />
          </Section>
        </div>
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
  const pathname = usePathname();
  const search = useSearchParams();
  const { role } = useSession();

  if (error && !isNew) return <ErrorState message={error.message} />;
  if (!collections || (!doc && !isNew)) return <LoadingState />;
  if (!info) return <ErrorState message="This content type doesn't exist" />;
  const title = info.single ? info.title : titleOf((doc?.draft ?? doc?.published)?.data?.en as Record<string, unknown> | undefined, docKey);
  // One step back: an item → its list → the document's cards → the content list.
  const parts = partsOf(info.json_schema as JsonSchema, collection, canRestore(role));
  const { part, item } = openPartOf(parts, search);
  const isPartOpen = part !== null && parts.length > 1;
  const backHref = isPartOpen ? `${pathname}${partQuery(item !== null ? part.id : null)}` : info.single ? null : `/content/${collection}`;
  const backLabel = isPartOpen ? (item !== null ? part.title : title) : info.title;

  return (
    <>
      <header className="animate-enter mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          {backHref && (
            <Link href={backHref} className="group mb-3 inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-black">
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" /> {backLabel}
            </Link>
          )}
          <PageTitle>{title}</PageTitle>
          <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-500">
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
