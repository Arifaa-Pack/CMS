"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  type DocumentOut, type LocalizedData, discardDraft, publishDocument, saveDraft, startPreview, unpublishDocument, useCollections, useDocument, useWebsite, websitePathOf,
} from "@/lib/api/cms";
import { DeleteDocument } from "@/components/editor/DeleteDocument";
import { DuplicateDocument } from "@/components/editor/DuplicateDocument";
import { type Confirmation, VersionHistory } from "@/components/editor/VersionHistory";
import { showToast } from "@/components/Toaster";
import { Button, ErrorState, LoadingState, Section, SegmentedControl, StatusPill } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmButton";
import { PageTitle, PageTitleAction } from "@/components/PageTitle";
import { type JsonSchema, type Lang, formatProblems, prune } from "@/components/editor/SchemaForm";
import { canRestore } from "@/config/roles";
import { useSession } from "@/store/session";
import { MAIN_PART, PartCards, PartForm, openPartOf, partQuery, partsOf } from "@/components/editor/EditorParts";
import { TextInput } from "@/components/forms";
import { SeoPreview } from "@/components/editor/SeoPreview";
import { ScheduleButton, ScheduledNote } from "@/components/editor/SchedulePublish";

const LANGUAGES = [
  { id: "en", label: "English" },
  { id: "ar", label: "العربية" },
] as const;
/** The name an editor knows a document by (its English title, name or question), else its key. */
const titleOf = (english: Record<string, unknown> | undefined, fallback: string) => String(english?.title ?? english?.name ?? english?.question ?? english?.company_name ?? fallback);
/** What a one-document type is for, shown under its title instead of a status (team review, 19 Dec). */
const SINGLE_LINES: Record<string, string> = { site: "Company details, contacts and settings for the whole website." };
const statusOf = (doc: DocumentOut) => (doc.draft && doc.published ? "changed" : doc.published ? "published" : "draft");

/**
 * While there are unsaved changes: a click on a link in the CMS is held (caught before Next.js handles it) and the
 * CMS's own dialog asks first; Cancel in a form asks too. A reload or closing the tab can only use the browser's box
 * (browsers allow no other).
 */
function useLeaveWarning(isChanged: boolean) {
  const router = useRouter();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  // Set once "Leave" is chosen, so nothing asks again while the next page loads.
  const isLeaving = useRef(false);
  useEffect(() => {
    if (!isChanged) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isLeaving.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || isLeaving.current) return;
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
  const leave = (target: string) => {
    isLeaving.current = true;
    setLeaveTo(null);
    router.push(target);
  };
  return { leaveTo, ask: setLeaveTo, stay: () => setLeaveTo(null), leave };
}

/** Changes not saved yet, kept on this computer while typing (team review, 19 Dec), so a reload or a crash loses
 * nothing. They only come back onto the same draft they started from. */
interface UnsavedCopy {
  revision: number | null;
  data: LocalizedData;
  sortOrder: number;
}
const copyKeyOf = (collection: string, docKey: string) => `cms:unsaved:${collection}:${docKey}`;
function readCopy(copyKey: string, revision: number | null) {
  try {
    const copy = JSON.parse(localStorage.getItem(copyKey) ?? "null") as UnsavedCopy | null;
    return copy?.revision === revision ? copy : null;
  } catch {
    return null;
  }
}

/** The form for one document, started from its draft (or the live version, or empty for a new one). */
function EditorForm({ collection, docKey, schema, doc, isNew, isSingle }: { collection: string; docKey: string; schema: JsonSchema; doc: DocumentOut | null; isNew: boolean; isSingle: boolean }) {
  const router = useRouter();
  const start = (doc?.draft ?? doc?.published)?.data as LocalizedData | undefined;
  const copyKey = copyKeyOf(collection, docKey);
  const revision = doc?.draft?.revision ?? null;
  const [restored] = useState(() => readCopy(copyKey, revision));
  const [data, setData] = useState<LocalizedData>(() => restored?.data ?? structuredClone(start ?? { en: {}, ar: {} }));
  // Position in the content list and on the website (sort_order); left as it is unless the editor changes it.
  const [sortOrder, setSortOrder] = useState(restored?.sortOrder ?? doc?.sort_order ?? 0);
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
  /**
   * Team review (19 Dec), "Leave without saving?" → Leave: a link out of this item goes there; a link inside it (its
   * cards) or Cancel goes back to the content list, changes thrown away (a one-document type has no list: its cards).
   * The dialog's Cancel keeps everything as it is.
   */
  const leave = () => {
    const to = leaveWarning.leaveTo;
    if (!to) return;
    localStorage.removeItem(copyKey);
    if (new URL(to, window.location.href).pathname !== pathname) return leaveWarning.leave(to);
    if (!isSingle) return leaveWarning.leave(`/content/${collection}`);
    leaveWarning.stay();
    setData(structuredClone(start ?? { en: {}, ar: {} }));
    go(null);
  };

  useEffect(() => {
    if (restored) showToast("Your unsaved changes are back");
  }, [restored]);
  useEffect(() => {
    if (!isChanged) return localStorage.removeItem(copyKey);
    const timer = setTimeout(() => localStorage.setItem(copyKey, JSON.stringify({ revision, data, sortOrder } satisfies UnsavedCopy)), 800);
    return () => clearTimeout(timer);
  }, [copyKey, revision, data, sortOrder, isChanged]);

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
      // One message only (team, 23 Dec): "Preview ready" when the page opens, else why there is no page.
      if (token?.url) {
        window.open(token.url, "_blank", "noopener");
        showToast("Preview ready");
      } else if (token) showToast(`The website address isn't set on the backend yet, so there's no page to preview${token.path ? ` (it would open ${token.path})` : ""}`);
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
        Preview
      </Button>
      <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note" aria-label="Publish note" maxLength={500} className="glass h-10 w-32 min-w-0 flex-1 rounded-full lg:w-44 px-4 text-sm shadow-sm outline-none placeholder:text-neutral-400 focus:bg-white lg:flex-none" />
    </>
  );

  const saveAndBack = () => void busy(save).then((saved) => saved && back());
  const canSave = isChanged && !isBusy && problems.length === 0;
  // Ctrl+S (⌘S on a Mac) saves the draft and stays where it is.
  const onSaveKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    if (canSave) void busy(save);
  });
  useEffect(() => {
    window.addEventListener("keydown", onSaveKey);
    return () => window.removeEventListener("keydown", onSaveKey);
  }, []);
  const website = useWebsite();
  const host = website.url?.replace(/^https?:\/\//, "") ?? "";
  const seoText = (field: string) => String((data[lang]?.seo as Record<string, unknown> | undefined)?.[field] || (english.seo as Record<string, unknown> | undefined)?.[field] || "");
  const canPublish = !isBusy && missing.length === 0 && problems.length === 0 && (isChanged || Boolean(doc?.draft));
  const cancel = () => (isChanged ? leaveWarning.ask(pathname) : back());

  return (
    <>
      {isHome && (
        <>
          {/* Phone and tablet (below 1024 px, team 26 Dec: the bar wrapped at 768 px): with the language switch, Preview and Note get a row of their own; without it (a section is open) they
              sit in the bar beside Publish, so the bar has no empty space (team, 23 Dec). */}
          {!part && <div className="mb-2 flex items-center gap-2 lg:hidden">{extras}</div>}
          {/* Solid backdrop so the page never shows through while it scrolls underneath. */}
          <div className="animate-enter panel sticky top-2 z-20 mb-5 flex flex-wrap items-center gap-2 rounded-full! p-2">
            {!part && <SegmentedControl options={LANGUAGES} value={lang} onChange={setLang} label="Language" />}
            <span className={`flex-1 ${part ? "max-lg:hidden" : ""}`} />
            {isChanged && <span className="hidden text-xs font-medium text-neutral-500 lg:inline">Unsaved Changes</span>}
            <div className={`items-center gap-2 lg:flex ${part ? "flex min-w-0 flex-1 lg:flex-none" : "hidden"}`}>{extras}</div>
            <ScheduleButton collection={collection} docKey={docKey} note={note} disabled={!canPublish} beforeSchedule={async () => !isChanged || Boolean(await busy(save))} onScheduled={() => setNote("")} />
            <Button className="max-lg:px-4" disabled={!canPublish} onClick={() => void publish()}>
              Publish
            </Button>
          </div>
          <ScheduledNote collection={collection} docKey={docKey} />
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
          onListChange={(change) =>
            setData((current) => {
              const englishItems = (current.en?.[part.id] ?? []) as unknown[];
              const arabicItems = current.ar?.[part.id];
              // An Arabic list is filled up to the English one first, so positions match.
              const arabic = Array.isArray(arabicItems) ? { ...current.ar, [part.id]: change(englishItems.map((_, index) => arabicItems[index] ?? {})) } : current.ar;
              return { en: { ...current.en, [part.id]: change(englishItems) }, ar: arabic };
            })
          }
          onSave={saveAndBack}
          onCancel={cancel}
          onOpenItem={(index) => go(part.id, index)}
          canSave={canSave}
          extra={
            part.id === "seo" ? (
              <SeoPreview address={`${host}${lang === "ar" ? "/ar" : ""}${websitePathOf(collection, docKey, english, website.productPages) ?? ""}`} title={seoText("title") || titleOf(english, docKey)} description={seoText("description")} />
            ) : (
              !isSingle && part.id === MAIN_PART && <TextInput label="Order In Lists" type="number" min={0} step={1} value={sortOrder || ""} placeholder="0" onChange={(event) => setSortOrder(Number(event.target.value) || 0)} className="max-w-40" />
            )
          }
        />
      ) : (
        <PartCards parts={parts} onOpen={(partId) => go(partId)} />
      )}

      {isHome && (
      <div className="mt-4 flex flex-wrap gap-2 max-lg:grid max-lg:grid-cols-2 max-lg:*:w-full max-lg:[&>div]:col-span-2 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2">
        {/* Phone / tablet: an even 2-column grid (the buttons wrapped unevenly); an opened form takes the full row. */}
        <Button variant="secondary" onClick={() => setShowVersions((open) => !open)} disabled={isNew}>
          Versions
        </Button>
        {doc?.draft && (
          <Button variant="secondary" disabled={isBusy} onClick={() => setConfirmation({ text: "Discard the draft?", detail: doc.published ? "The live version stays on the website." : "It was never published, so its content is lost.", label: "Discard", run: discard })}>
            Discard Draft
          </Button>
        )}
        {doc?.published && !isSingle && (
          <Button variant="secondary" disabled={isBusy} onClick={() => setConfirmation({ text: "Take it off the website?", detail: "You can publish it again.", label: "Take Off", run: () => busy(() => unpublishDocument(collection, docKey)) })}>
            Take Off The Website
          </Button>
        )}
        {!isNew && !isSingle && <DuplicateDocument collection={collection} data={data} />}
        {!isNew && !isSingle && <DeleteDocument collection={collection} docKey={docKey} isLive={Boolean(doc?.published)} />}
      </div>
      )}
      {confirmation && <ConfirmDialog question={confirmation.text} detail={confirmation.detail} confirmLabel={confirmation.label} onConfirm={() => void confirmation.run().then(() => setConfirmation(null))} onCancel={() => setConfirmation(null)} />}
      {leaveWarning.leaveTo && <ConfirmDialog question="Leave without saving?" detail="Your changes will be lost." confirmLabel="Leave" onConfirm={leave} onCancel={leaveWarning.stay} />}
      {isHome && showVersions && (
        <div className="mt-4">
          <Section title="Versions">
            <VersionHistory collection={collection} docKey={docKey} draft={doc?.draft ?? null} live={doc?.published ?? null} onConfirm={setConfirmation} />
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
  const website = useWebsite();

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
  const livePath = doc?.published && websitePathOf(collection, docKey, doc.published.data?.en as Record<string, unknown> | undefined, website.productPages);

  return (
    <>
      <header className="animate-enter mb-4 flex flex-wrap items-end justify-between gap-3">
        {/* Phone and tablet (team, 23 Dec): the arrow on the left and the state on the right of one line, no extra space. */}
        <div className="max-lg:flex max-lg:w-full max-lg:items-center max-lg:justify-between max-lg:gap-3">
          {backHref && (
            // Phone and tablet (team, 23 Dec): just the arrow; the name beside the logo already says where it goes.
            <Link href={backHref} aria-label={`Back to ${backLabel}`} className="group mb-3 inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-black max-lg:mb-0">
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1 max-lg:size-5" /> <span className="max-lg:hidden">{backLabel}</span>
            </Link>
          )}
          <PageTitle>{title}</PageTitle>
          <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-500">
            {info.single ? <span className="max-lg:hidden">{SINGLE_LINES[collection]}</span> : isNew ? "New: not saved yet" : doc && <StatusPill status={statusOf(doc)} />}
            {/* Team review (19 Dec): the live page, from the website address in Site settings. */}
            {website.url && livePath && (
              <a href={`${website.url}${livePath}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-black underline-offset-4 hover:underline max-lg:hidden">
                View On Website
              </a>
            )}
          </p>
        </div>
      </header>
      {/* Phone and tablet (team, 23 Dec): View On Website at the right of the product's name, in the top bar. */}
      {website.url && livePath && (
        <PageTitleAction>
          <a href={`${website.url}${livePath}`} target="_blank" rel="noopener noreferrer" className="text-sm font-medium whitespace-nowrap text-black underline-offset-4 hover:underline">
            View On Website
          </a>
        </PageTitleAction>
      )}
      {/* A fresh form whenever the stored draft or live version changes (after a save, publish or restore). */}
      <EditorForm key={`${doc?.draft?.revision ?? "-"}:${doc?.published?.number ?? "-"}:${doc?.draft?.number ?? "-"}`} collection={collection} docKey={docKey} schema={info.json_schema as JsonSchema} doc={doc ?? null} isNew={isNew} isSingle={info.single} />
    </>
  );
}
