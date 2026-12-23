"use client";

import { Plus, SearchX, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { canRestore } from "@/config/roles";
import { MEDIA_ACCEPT, type MediaItem, deleteMedia, restoreMedia, saveAlt, uploadMedia, useMedia } from "@/lib/api/cms";
import { useSession } from "@/store/session";
import { TextInput } from "@/components/forms";
import { MediaThumb, VideoPlayer } from "@/components/editor/MediaField";
import { Button, CAPS_LABEL, ErrorState, LoadingState, PageHeader, enterDelay } from "@/components/ui";
import { SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { FiltersButton } from "@/components/FiltersButton";
import { PAGE_SIZE, Pagination, usePaging } from "@/components/Pagination";
import { useStoredState } from "@/hooks/useRemembered";

const KINDS = [
  { value: "all", label: "All Files" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
  { value: "application", label: "PDFs and files" },
] as const;
type Kind = (typeof KINDS)[number]["value"];

/** Team review (19 Dec): newest first (the API's order), the largest first, or by name. */
type SortBy = "" | "SIZE" | "NAME";
const SORTS: { value: SortBy; label: string }[] = [
  { value: "", label: "Newest" },
  { value: "SIZE", label: "Largest" },
  { value: "NAME", label: "Name" },
];
const FILTER = "glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white";

/** "image/jpeg" → "JPEG image", "application/pdf" → "PDF", "model/gltf-binary" → "3D model". */
function typeLabel(contentType: string): string {
  const [group, subtype = ""] = contentType.split("/");
  if (subtype === "pdf") return "PDF";
  if (group === "model") return "3D model";
  const format = subtype.replace(/^x-|\+xml$/g, "").toUpperCase();
  return group === "image" || group === "video" ? `${format} ${group}` : format || contentType;
}

const sizeOf = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** One file: preview, details and its alt text per language (what the picture shows, for screen readers and search). */
function MediaCard({ item, index, onDeleted }: { item: MediaItem; index: number; onDeleted: (item: MediaItem) => void }) {
  const [altEn, setAltEn] = useState(item.alt.en ?? "");
  // 4 Dec: delete (soft) with an optional reason; pages that use the file keep it.
  const [deleteReason, setDeleteReason] = useState<string | null>(null);
  const [altAr, setAltAr] = useState(item.alt.ar ?? "");
  // The alt text form opens on click, so the cards stay short.
  const [isAltOpen, setIsAltOpen] = useState(false);
  const isChanged = altEn !== (item.alt.en ?? "") || altAr !== (item.alt.ar ?? "");
  return (
    <li className="animate-enter lift panel space-y-3 p-4" style={enterDelay(index)}>
      <div className="flex items-start gap-3">
        <MediaThumb item={item} size="size-20" />
        <div className="min-w-0 text-xs text-neutral-500">
          <p className="truncate text-sm font-medium text-black max-lg:line-clamp-2 max-lg:whitespace-normal max-lg:wrap-break-word" title={item.filename}>
            {item.filename}
          </p>
          <p>{typeLabel(item.content_type)}</p>
          {item.content_type.startsWith("image/") && !item.alt.en && <p className="mt-0.5 text-xs font-medium text-black">No Alt Text</p>}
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
      {/* Alt Text and Delete side by side (Delete sat lower than Alt Text); each opens its form under them. */}
      {(!isAltOpen || deleteReason === null) && (
        <div className="flex flex-wrap gap-2 max-lg:grid max-lg:grid-cols-2 max-lg:*:w-full">
          {!isAltOpen && (
            <Button variant="secondary" onClick={() => setIsAltOpen(true)}>
              Alt Text
            </Button>
          )}
          {deleteReason === null && (
            <Button variant="secondary" onClick={() => setDeleteReason("")}>
              Delete
            </Button>
          )}
        </div>
      )}
      {isAltOpen && (
        <div className="space-y-3">
          <TextInput label="Alt Text (English)" autoFocus value={altEn} onChange={(event) => setAltEn(event.target.value)} />
          <TextInput label="Alt Text (Arabic)" dir="rtl" value={altAr} onChange={(event) => setAltAr(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button disabled={!isChanged} onClick={() => void saveAlt(item, Object.fromEntries(Object.entries({ en: altEn.trim(), ar: altAr.trim() }).filter(([, text]) => text))).then((saved) => saved && setIsAltOpen(false))}>
              Save
            </Button>
            <Button variant="secondary" onClick={() => (setIsAltOpen(false), setAltEn(item.alt.en ?? ""), setAltAr(item.alt.ar ?? ""))}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {deleteReason !== null && (
        <div className="space-y-3">
          <p className={CAPS_LABEL}>Delete this file?</p>
          <p className="text-xs text-neutral-500">Pages that use it keep it. The manager or the MD can restore it.</p>
          <TextInput label="Reason" autoFocus value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} maxLength={500} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void deleteMedia(item, deleteReason).then((deleted) => deleted && onDeleted(item))}>Delete</Button>
            <Button variant="secondary" onClick={() => setDeleteReason(null)}>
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
  // Kept in this tab (the sort in this browser), so back from another page finds the library as it was.
  const [kind, setKind] = useStoredState<Kind>("cms:media:kind", "all", "session");
  const { data: media, error } = useMedia(kind === "all" ? undefined : kind);
  const fileInput = useRef<HTMLInputElement>(null);
  // The file being sent and how much of it (0–1), for the progress bar.
  const [uploading, setUploading] = useState<{ name: string; progress: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [search, setSearch] = useStoredState("cms:media:search", "", "session");
  const [sortBy, setSortBy] = useStoredState<SortBy>("cms:media:sort", "");
  const [isMissingAltOnly, setIsMissingAltOnly] = useStoredState("cms:media:missing-alt", false, "session");
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const needle = search.trim().toLowerCase();
  const filtered = media?.filter((item) => (!needle || item.filename.toLowerCase().includes(needle)) && (!isMissingAltOnly || (item.content_type.startsWith("image/") && !item.alt.en))) ?? [];
  const shown = sortBy === "SIZE" ? [...filtered].sort((a, b) => b.size_bytes - a.size_bytes) : sortBy === "NAME" ? [...filtered].sort((a, b) => a.filename.localeCompare(b.filename)) : filtered;
  const paging = usePaging(shown, PAGE_SIZE, "cms:media");
  const { role } = useSession();
  // The API has no list of deleted files, so the ones deleted here stay restorable until the page is left.
  const [recentlyDeleted, setRecentlyDeleted] = useState<MediaItem[]>([]);
  const restore = (item: MediaItem) => void restoreMedia(item).then((restored) => restored && setRecentlyDeleted((current) => current.filter((entry) => entry.id !== item.id)));

  const upload = async (files: FileList | null) => {
    if (!files?.length || uploading) return;
    for (const file of Array.from(files)) {
      setUploading({ name: file.name, progress: 0 });
      await uploadMedia(file, "", (progress) => setUploading({ name: file.name, progress }));
    }
    setUploading(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  // The filters, shared by the laptop row and the phone panel (full width there).
  const filters = (
    <>
      <Dropdown label="File type" value={kind} options={KINDS} onChange={(next) => setKind(next as Kind)} className={`${FILTER} max-lg:w-full ${kind === "all" ? "text-neutral-600" : "text-black"}`} />
      <Dropdown label="Sort" value={sortBy} options={SORTS} onChange={(next) => setSortBy(next as SortBy)} className={`${FILTER} max-lg:w-full ${sortBy ? "text-black" : "text-neutral-600"}`} />
      <button
        type="button"
        aria-pressed={isMissingAltOnly}
        onClick={() => setIsMissingAltOnly(!isMissingAltOnly)}
        className={`press h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm transition-colors ${isMissingAltOnly ? "bg-black text-white" : "glass text-neutral-600 hover-white"}`}
      >
        Missing Alt Text
      </button>
    </>
  );

  return (
    // Files dropped anywhere on the page are uploaded (team review, 19 Dec).
    <div
      onDragOver={(event) => (event.preventDefault(), setIsDragging(true))}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setIsDragging(false)}
      onDrop={(event) => (event.preventDefault(), setIsDragging(false), void upload(event.dataTransfer.files))}
    >
      {isDragging && (
        <div className="pointer-events-none fixed inset-4 z-50 grid place-items-center rounded-[1.75rem] border-2 border-dashed border-black bg-white/80 backdrop-blur">
          <p className="flex items-center gap-2 text-lg font-medium">
            <Upload className="size-5" /> Drop To Upload
          </p>
        </div>
      )}
      <PageHeader title="Media Library" subtitle="Photos, videos and files for the website.">
        <input ref={fileInput} type="file" accept={MEDIA_ACCEPT} multiple hidden onChange={(event) => void upload(event.target.files)} />
        <Button disabled={Boolean(uploading)} onClick={() => fileInput.current?.click()} className="max-lg:hidden">
          {uploading ? "Uploading" : "Upload"}
        </Button>
      </PageHeader>
      <div className="mb-4 hidden flex-wrap items-center gap-2 lg:flex">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        {filters}
      </div>
      {/* Phone and tablet (as the CRM): search, the filter icon and a round + (upload) in one line; the icon shows the filters. */}
      <div className="relative z-10 mb-4 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchBox value={search} onChange={setSearch} placeholder="Search" />
          </div>
          <FiltersButton isOpen={areFiltersOpen} count={Number(kind !== "all") + Number(Boolean(sortBy)) + Number(isMissingAltOnly)} onToggle={() => setAreFiltersOpen((open) => !open)} />
          <Button aria-label="Upload" disabled={Boolean(uploading)} onClick={() => fileInput.current?.click()} className="size-10 shrink-0 px-0!">
            <Plus className="size-4" />
          </Button>
        </div>
        {/* File type and Sort side by side, Missing Alt Text across the full width under them. */}
        {areFiltersOpen && <div className="animate-enter mt-2 grid grid-cols-2 gap-2 [&>button]:col-span-2">{filters}</div>}
      </div>
      {uploading && (
        <div className="animate-enter panel mb-4 space-y-2 p-4" role="status">
          <p className="flex justify-between gap-3 text-sm font-medium">
            <span className="truncate">{uploading.name}</span>
            <span className="shrink-0 tabular-nums">{Math.round(uploading.progress * 100)}%</span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-black/10">
            <div className="h-full rounded-full bg-black transition-[width]" style={{ width: `${Math.max(2, uploading.progress * 100)}%` }} />
          </div>
        </div>
      )}
      {recentlyDeleted.length > 0 && (
        <section className="animate-enter panel mb-4 space-y-2 p-4">
          <p className={CAPS_LABEL}>Deleted Just Now</p>
          {!canRestore(role) && <p className="text-xs text-neutral-500">The manager or the MD can restore these.</p>}
          <ul className="divide-y divide-dashed divide-neutral-200">
            {recentlyDeleted.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0 truncate max-lg:line-clamp-2 max-lg:whitespace-normal max-lg:wrap-break-word">{item.filename}</span>
                {canRestore(role) && (
                  <Button variant="secondary" onClick={() => restore(item)}>
                    Restore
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
      ) : shown.length === 0 ? (
        <div className="animate-enter panel flex flex-col items-center py-16 text-center">
          <SearchX className="size-6 text-neutral-400" />
          <p className="mt-3 font-medium">{media.length === 0 ? "No files yet" : "Nothing matches"}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {paging.pageItems.map((item, index) => (
            <MediaCard key={item.id} item={item} index={index} onDeleted={(deleted) => setRecentlyDeleted((current) => [deleted, ...current])} />
          ))}
        </ul>
      )}
      <Pagination {...paging} />
    </div>
  );
}
