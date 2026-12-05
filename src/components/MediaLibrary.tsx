"use client";

import { RotateCcw, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { canRestore } from "@/config/roles";
import { MEDIA_ACCEPT, type MediaItem, deleteMedia, restoreMedia, saveAlt, uploadMedia, useMedia } from "@/lib/api/cms";
import { useSession } from "@/store/session";
import { INPUT } from "@/components/forms";
import { MediaThumb, VideoPlayer } from "@/components/editor/MediaField";
import { Button, ErrorState, LoadingState, PageHeader, SegmentedControl, enterDelay } from "@/components/ui";

const KINDS = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos" },
  { id: "application", label: "PDFs and files" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

const sizeOf = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** One file: preview, details and its alt text per language (what the picture shows, for screen readers and search). */
function MediaCard({ item, index, onDeleted }: { item: MediaItem; index: number; onDeleted: (item: MediaItem) => void }) {
  const [altEn, setAltEn] = useState(item.alt.en ?? "");
  // 4 Dec: delete (soft) with an optional reason; pages that use the file keep it.
  const [deleteReason, setDeleteReason] = useState<string | null>(null);
  const [altAr, setAltAr] = useState(item.alt.ar ?? "");
  const isChanged = altEn !== (item.alt.en ?? "") || altAr !== (item.alt.ar ?? "");
  return (
    <li className="animate-enter lift panel space-y-3 p-4" style={enterDelay(index)}>
      <div className="flex items-start gap-3">
        <MediaThumb item={item} size="size-20" />
        <div className="min-w-0 text-xs text-neutral-500">
          <p className="truncate text-sm font-medium text-black" title={item.filename}>
            {item.filename}
          </p>
          <p>{item.content_type}</p>
          <p>
            {sizeOf(item.size_bytes)}
            {item.width && item.height && ` · ${item.width}×${item.height}`}
          </p>
          <a href={item.src} target="_blank" rel="noreferrer" className="underline hover:text-black">
            Open
          </a>
        </div>
      </div>
      <VideoPlayer item={item} />
      <input value={altEn} onChange={(event) => setAltEn(event.target.value)} placeholder="Alt text (English)" aria-label="Alt text in English" className={INPUT} />
      <input dir="rtl" value={altAr} onChange={(event) => setAltAr(event.target.value)} placeholder="النص البديل (Arabic)" aria-label="Alt text in Arabic" className={INPUT} />
      {isChanged && (
        <Button className="w-full" onClick={() => void saveAlt(item, Object.fromEntries(Object.entries({ en: altEn.trim(), ar: altAr.trim() }).filter(([, text]) => text)))}>
          Save alt text
        </Button>
      )}
      {deleteReason === null ? (
        <button type="button" onClick={() => setDeleteReason("")} className="press rounded-full px-3 py-1.5 text-xs font-medium text-neutral-500 hover:bg-black/5 hover:text-black">
          Delete…
        </button>
      ) : (
        <div className="space-y-2 rounded-2xl border border-black p-3">
          <p className="text-xs text-neutral-600">Pages that use it keep it. The manager or the MD can restore it.</p>
          <input autoFocus value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} placeholder="Reason (optional)" aria-label="Reason for deleting" maxLength={500} className={INPUT} />
          <div className="flex gap-2">
            <Button className="h-9 px-4 text-xs" onClick={() => void deleteMedia(item, deleteReason).then((deleted) => deleted && onDeleted(item))}>
              Delete
            </Button>
            <Button variant="secondary" className="h-9 px-4 text-xs" onClick={() => setDeleteReason(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** §3 Media: images up to 15 MB, videos 300 MB, PDFs 30 MB, 3D models 50 MB, sent straight from the browser to storage. */
export function MediaLibrary() {
  const [kind, setKind] = useState<Kind>("all");
  const { data: media, error } = useMedia(kind === "all" ? undefined : kind);
  const fileInput = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { role } = useSession();
  // The API has no list of deleted files, so the ones deleted here stay restorable until the page is left.
  const [recentlyDeleted, setRecentlyDeleted] = useState<MediaItem[]>([]);
  const restore = (item: MediaItem) => void restoreMedia(item).then((restored) => restored && setRecentlyDeleted((current) => current.filter((entry) => entry.id !== item.id)));

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setIsUploading(true);
    for (const file of Array.from(files)) await uploadMedia(file, "");
    setIsUploading(false);
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <>
      <PageHeader title="Media library" subtitle="Images up to 15 MB, videos 300 MB, PDFs 30 MB, 3D models (GLB) 50 MB">
        <input ref={fileInput} type="file" accept={MEDIA_ACCEPT} multiple hidden onChange={(event) => void upload(event.target.files)} />
        <Button disabled={isUploading} onClick={() => fileInput.current?.click()}>
          <Upload className="size-4" /> {isUploading ? "Uploading…" : "Upload"}
        </Button>
      </PageHeader>
      <div className="mb-4">
        <SegmentedControl options={KINDS} value={kind} onChange={setKind} label="File type" />
      </div>
      {recentlyDeleted.length > 0 && (
        <section className="animate-enter panel mb-4 space-y-2 p-4">
          <p className="text-sm font-semibold">Deleted just now</p>
          {!canRestore(role) && <p className="text-xs text-neutral-500">The manager or the MD can restore these.</p>}
          <ul className="divide-y divide-dashed divide-neutral-200">
            {recentlyDeleted.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0 truncate">{item.filename}</span>
                {canRestore(role) && (
                  <Button variant="secondary" className="h-8 px-3 text-xs" onClick={() => restore(item)}>
                    <RotateCcw className="size-3.5" /> Restore
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && !media ? (
        <ErrorState message={error.message} />
      ) : !media ? (
        <LoadingState />
      ) : media.length === 0 ? (
        <p className="panel py-12 text-center text-sm text-neutral-400">No files yet</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {media.map((item, index) => (
            <MediaCard key={item.id} item={item} index={index} onDeleted={(deleted) => setRecentlyDeleted((current) => [deleted, ...current])} />
          ))}
        </ul>
      )}
    </>
  );
}
