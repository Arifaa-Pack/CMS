"use client";

/**
 * The editor side of kx.cms (CMS_API.md): content types and their JSON Schemas, documents with a draft and a
 * live version, publish / unpublish, versions and restore, preview, and the media library.
 */
import { showToast } from "@/components/Toaster";
import { ApiError, api, unwrap, type Schemas } from "./client";
import { revalidate, useApi } from "./use-api";

export type CollectionInfo = Schemas["CollectionInfo"];
export type DocumentSummary = Schemas["DocumentSummary"];
export type DocumentOut = Schemas["DocumentOut"];
export type Version = Schemas["VersionOut"];
export type VersionSummary = Schemas["VersionSummary"];
export type MediaItem = Schemas["MediaOut"];
export type DeletedDocument = Schemas["DeletedDocumentOut"];
export type DeletedMedia = Schemas["DeletedMediaOut"];
export type MediaUse = Schemas["MediaUseOut"];
export type SearchHit = Schemas["SearchHitOut"];
/** #199 (17 Dec): a deleted document in full: every version, newest first (its content, who, when). */
export type DeletedDocumentDetail = Schemas["DeletedDocumentDetailOut"];
/** Content per language: {"en": {...}, "ar": {...}}. English is complete; Arabic holds what is translated. */
export type LocalizedData = { en?: Record<string, unknown>; ar?: Record<string, unknown> };

/** Where a content type opens: a one-document type (site settings) goes straight to its editor, skipping the list. */
export const collectionHref = (collection: CollectionInfo) => (collection.single ? `/content/${collection.name}/${collection.name}` : `/content/${collection.name}`);

const COLLECTIONS = "cms:collections";
const docsKey = (collection: string) => `cms:docs:${collection}`;
const docKey = (collection: string, key: string) => `cms:doc:${collection}:${key}`;
const MEDIA = "cms:media";
const DELETED = "cms:deleted";
const ALL_DOCS = "cms:all-docs";

/** CMS-AUTHOR: the name when the backend sends it; a system job in words; a bare id as "a colleague". */
const SYSTEM_AUTHORS: Record<string, string> = { "system:import-site": "Website import", "system:erp-import": "ERP import", "system:product-workbook": "CRM catalogue" };
export const authorLabel = (id: string | null | undefined, name?: string | null) => name || (id && SYSTEM_AUTHORS[id]) || (id && !/^(user|system):/.test(id) ? id : "a colleague");
/** 4 Dec: an ERP import in the CRM leaves a product draft with the new packing for the editor to review. */
export const isErpDraft = (author: string | null | undefined) => author === "system:erp-import";
/** #173 / #205 (16 Dec): a product the CRM sent (an ERP item with no website page, or one the manager added): a draft to check. */
export const isCrmDraft = (author: string | null | undefined) => author === "system:product-workbook";

const docPath = (collection: string, key: string) => ({ params: { path: { collection, key } } });

/** Runs a change, toasts the outcome and reloads the affected reads; refusals show the backend's message. */
export async function runAction<T>(call: () => Promise<T>, success: string, refresh: string[]): Promise<T | undefined> {
  try {
    const result = await call();
    showToast(success);
    revalidate(...refresh);
    return result;
  } catch (error) {
    showToast(messageOf(error));
    if (error instanceof ApiError && error.status === 409) revalidate(...refresh);
    return undefined;
  }
}

/** The backend's reasons (CMS_API.md §7) in plain words; anything else keeps its own message. */
function messageOf(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong";
  // 4 Dec: the key belongs to a deleted document.
  if (error.reason === "cms_deleted") return "This key belongs to a deleted document: ask the manager or the MD to restore it, or use another key";
  if (error.status === 409) return "A colleague saved this meanwhile: it was reloaded, please make your change again";
  const reasons: Record<string, string> = {
    cms_price: "No prices in content: prices only appear in the CRM's approved quotes",
    cms_family: "Publish the product's family first",
    cms_no_draft: "There is no draft to publish",
    cms_media_type: "This file type isn't allowed here",
    cms_media_size: "This file is too large",
  };
  return (error.reason && reasons[error.reason]) || error.message;
}

// ---------- Reads ----------

export const useCollections = () => useApi(COLLECTIONS, async () => unwrap(await api.GET("/v1/cms/collections")));
export const useDocuments = (collection: string | null) =>
  useApi(collection ? docsKey(collection) : null, async () => unwrap(await api.GET("/v1/cms/collections/{collection}", { params: { path: { collection: collection! } } })));
/** Overview: every content type's list in one read, each item with its type (search, waiting, recent changes). */
export const useAllDocuments = (collections: CollectionInfo[] | undefined) =>
  useApi(collections ? ALL_DOCS : null, async () =>
    (await Promise.all(collections!.map(async (collection) => unwrap(await api.GET("/v1/cms/collections/{collection}", { params: { path: { collection: collection.name } } })).map((document) => ({ ...document, collection }))))).flat(),
  );
export const useDocument = (collection: string, key: string | null) =>
  useApi(key ? docKey(collection, key) : null, async () => unwrap(await api.GET("/v1/cms/collections/{collection}/{key}", docPath(collection, key!))));
export const useVersions = (collection: string, key: string | null) =>
  useApi(key ? `${docKey(collection, key)}:versions` : null, async () => unwrap(await api.GET("/v1/cms/collections/{collection}/{key}/versions", docPath(collection, key!))));

/** The website's address and its product-page switch, from Site settings; url is null until it is set there. */
export function useWebsite() {
  const { data } = useDocument("site", "site");
  const site = ((data?.published ?? data?.draft)?.data?.en ?? {}) as Record<string, unknown>;
  const url = String(site.site_url ?? site.website_url ?? "").trim().replace(/\/+$/, "");
  return { url: url || null, productPages: Boolean(site.product_pages) };
}

/** An item's address on the website: its own path, or a product's page (CMS_API §3: product_pages on → /products/<id>,
 * off → the quick view); null when it has no page of its own. */
export function websitePathOf(collection: string, key: string, english: Record<string, unknown> | undefined, productPages: boolean) {
  if (typeof english?.path === "string" && english.path.startsWith("/")) return english.path;
  if (collection === "products") return productPages ? `/products/${key}` : `/products?p=${encodeURIComponent(key)}`;
  return null;
}
/** A file type the library filters by (the API's `kind`). */
export type MediaKind = "image" | "video" | "application" | "model";
export const useMedia = (kind?: MediaKind) => useApi(`${MEDIA}:${kind ?? "all"}`, async () => unwrap(await api.GET("/v1/cms/media", { params: { query: { kind } } })));

const afterChange = (collection: string, key: string) => [docsKey(collection), docKey(collection, key), ALL_DOCS];

// ---------- Draft, publish, versions ----------

/** Send the revision you loaded (null for a new document): a colleague's newer save answers 409 and nothing is lost. */
export function saveDraft(collection: string, key: string, data: LocalizedData, revision: number | null, sortOrder?: number) {
  return runAction(
    async () => unwrap(await api.PUT("/v1/cms/collections/{collection}/{key}", { ...docPath(collection, key), body: { data, revision, sort_order: sortOrder ?? null } })),
    "Draft saved",
    afterChange(collection, key),
  );
}

/** Live on the website within about a minute; the AI's knowledge and the CRM product record follow. */
export function publishDocument(collection: string, key: string, note: string) {
  return runAction(
    async () => unwrap(await api.POST("/v1/cms/collections/{collection}/{key}/publish", { ...docPath(collection, key), body: { note: note.trim() || null } })),
    "Published: the website updates within about a minute",
    afterChange(collection, key),
  );
}

export function unpublishDocument(collection: string, key: string) {
  return runAction(
    async () => {
      unwrap(await api.POST("/v1/cms/collections/{collection}/{key}/unpublish", docPath(collection, key)));
      return true;
    },
    "Taken off the website",
    afterChange(collection, key),
  );
}

/** A document that was never published goes to the deleted list with its draft (the manager or the MD can restore it). */
export function discardDraft(collection: string, key: string) {
  return runAction(
    async () => {
      unwrap(await api.DELETE("/v1/cms/collections/{collection}/{key}/draft", docPath(collection, key)));
      return true;
    },
    "Draft discarded",
    afterChange(collection, key),
  );
}

/** Copies an earlier version into the draft; publish it to go live again. */
export function restoreVersion(collection: string, key: string, number: number) {
  return runAction(
    async () => unwrap(await api.POST("/v1/cms/collections/{collection}/{key}/versions/{number}/restore", { params: { path: { collection, key, number } } })),
    `Version ${number} copied into the draft: publish it to go live`,
    [...afterChange(collection, key), `${docKey(collection, key)}:versions`],
  );
}

/**
 * A 30-minute token; `url` opens the website in draft mode on the open document's page (CMS-PREVIEW), or the home page
 * for a document not saved yet. `url` is null until the website address is set on the backend.
 */
export function startPreview(collection: string, key: string, locale: "en" | "ar") {
  return runAction(async () => unwrap(await api.POST("/v1/cms/preview-token", { body: { collection, key, locale } })), "Preview ready", []);
}

// ---------- Delete (always soft) and restore: 4 Dec ----------

/** Every editor; a live page first comes off the website. Every version is kept. */
export function deleteDocument(collection: string, key: string, reason: string) {
  return runAction(
    async () => {
      unwrap(await api.DELETE("/v1/cms/collections/{collection}/{key}", { ...docPath(collection, key), body: { reason: reason.trim() || null } }));
      return true;
    },
    "Deleted: the manager or the MD can restore it",
    [...afterChange(collection, key), DELETED],
  );
}

// ---------- Many at once (team review, 19 Dec): the API has no bulk call, so one call per item and one toast ----------

export type BulkAction = "publish" | "unpublish" | "delete";
const BULK_DONE: Record<BulkAction, string> = { publish: "published", unpublish: "taken off the website", delete: "deleted" };

/**
 * #355 (19 Dec): one call for the whole selection (POST /v1/cms/collections/{c}/bulk). The backend does each item on
 * its own: a refused one (no draft, family not live ...) comes back in `refused` with its reason; the others go ahead.
 */
export async function runOnMany(collection: string, keys: string[], action: BulkAction, reason: string | null = null) {
  try {
    const result = unwrap(await api.POST("/v1/cms/collections/{collection}/bulk", { params: { path: { collection } }, body: { action, keys, note: null, reason } }));
    const refused = result.refused.map((item) => `${item.key}: ${item.detail}`).slice(0, 3).join(" · ");
    showToast(`${result.done.length} ${BULK_DONE[action]}${result.refused.length ? ` · ${result.refused.length} couldn't be (${refused})` : ""}`);
    return result.done.length;
  } catch (error) {
    showToast(error instanceof ApiError ? error.message : "The bulk action failed");
    return 0;
  } finally {
    revalidate(docsKey(collection), ...keys.map((key) => docKey(collection, key)), DELETED, ALL_DOCS);
  }
}

/** #355: the new display order (keys first to last; the ones left out follow). No draft is made. */
export const saveOrder = (collection: string, keys: string[]) =>
  runAction(async () => unwrap(await api.PUT("/v1/cms/order/{collection}", { params: { path: { collection } }, body: { keys } })), "Order saved", [docsKey(collection), ALL_DOCS]);

/** Manager / MD (null skips the call). */
export const useDeletedDocuments = (canSee: boolean) => useApi(canSee ? DELETED : null, async () => unwrap(await api.GET("/v1/cms/deleted")));
/** #199: one deleted document in full, loaded when its details open (null skips the call). */
export const useDeletedDocument = (item: DeletedDocument | null) =>
  useApi(item ? `${DELETED}:${item.collection}:${item.key}` : null, async () => unwrap(await api.GET("/v1/cms/deleted/{collection}/{key}", docPath(item!.collection, item!.key))));

/** It comes back as a draft: publish it to go live again. */
export function restoreDocument(item: DeletedDocument) {
  return runAction(
    async () => {
      unwrap(await api.POST("/v1/cms/deleted/{collection}/{key}/restore", docPath(item.collection, item.key)));
      return true;
    },
    "Restored as a draft: publish it to go live",
    [DELETED, ...afterChange(item.collection, item.key)],
  );
}

// ---------- Media (straight from the browser to storage) ----------

const MAX_BYTES: Record<string, number> = { image: 15, video: 300, application: 30, model: 50 };
/** CMS_API.md: the files the backend accepts (content type and its file endings). */
const ACCEPTED: Record<string, string[]> = {
  "image/webp": [".webp"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/avif": [".avif"],
  "image/svg+xml": [".svg"],
  "video/mp4": [".mp4"],
  "video/webm": [".webm"],
  "application/pdf": [".pdf"],
  "model/gltf-binary": [".glb"],
};
/** For the file pickers: only these can be chosen. */
export const MEDIA_ACCEPT = Object.entries(ACCEPTED).flat(2).join(",");

/** The file's content type, from the browser or (a GLB often has none) from its ending; null when not accepted. */
function contentTypeOf(file: File): string | null {
  if (file.type in ACCEPTED) return file.type;
  const name = file.name.toLowerCase();
  return Object.keys(ACCEPTED).find((type) => ACCEPTED[type].some((ending) => name.endsWith(ending))) ?? null;
}

const kindOf = (type: string) => (type.startsWith("model/") ? "model" : type.split("/")[0]);

async function sha256Of(file: File) {
  // The browser only offers this on https or localhost; a plain http:// network address can't upload.
  if (!crypto.subtle) throw new ApiError(0, "Uploads need a secure address: open the CMS on https (or localhost)");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The backend takes 1–20000 pixels or nothing (ConfirmIn); an SVG without a set size reports 0, so it sends nothing. */
const pixelsOf = (value: number) => (value > 0 && value <= 20_000 ? value : null);

function imageSizeOf(file: File): Promise<{ width: number | null; height: number | null }> {
  if (!file.type.startsWith("image/")) return Promise.resolve({ width: null, height: null });
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => (resolve({ width: pixelsOf(image.naturalWidth), height: pixelsOf(image.naturalHeight) }), URL.revokeObjectURL(image.src));
    image.onerror = () => resolve({ width: null, height: null });
    image.src = URL.createObjectURL(file);
  });
}

/** PUT straight to storage, reporting how much is sent (a 300 MB video takes a while); the status, or 0 when refused. */
function putToStorage(url: string, headers: Record<string, string>, file: File, onProgress?: (fraction: number) => void) {
  return new Promise<number>((resolve) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    request.onload = () => resolve(request.status);
    request.onerror = () => resolve(0);
    request.send(file);
  });
}

/** Start the upload (name, type, size, SHA-256), PUT the file to the returned address, then confirm it. */
export function uploadMedia(file: File, altEn: string, onProgress?: (fraction: number) => void) {
  const contentType = contentTypeOf(file);
  if (!contentType) {
    showToast("This file type isn't allowed: images (WebP, JPEG, PNG, AVIF, SVG), videos (MP4, WebM), PDF or GLB");
    return Promise.resolve(undefined);
  }
  const limitMb = MAX_BYTES[kindOf(contentType)] ?? 15;
  if (file.size > limitMb * 1024 * 1024) {
    showToast(`This file is too large: up to ${limitMb} MB`);
    return Promise.resolve(undefined);
  }
  return runAction(
    async () => {
      const started = unwrap(await api.POST("/v1/cms/media/uploads", { body: { filename: file.name, content_type: contentType, size: file.size, sha256: await sha256Of(file), alt: altEn.trim() ? { en: altEn.trim() } : {} } }));
      if (!started.already_uploaded && started.upload_url) {
        // Straight to storage (R2): a refusal here is the storage's, not the CMS backend's, so say so.
        const status = await putToStorage(started.upload_url, started.headers, file, onProgress);
        if (status === 0) throw new ApiError(0, "The storage refused the file: it must allow uploads from this site (ask the backend team)");
        if (status < 200 || status >= 300) throw new ApiError(status, `The storage refused the file (error ${status}): try again or ask the backend team`);
      }
      return unwrap(await api.POST("/v1/cms/media/{asset_id}/confirm", { params: { path: { asset_id: started.asset_id } }, body: await imageSizeOf(file) }));
    },
    `${file.name} uploaded`,
    [MEDIA],
  );
}

/** Every editor; pages that use the file keep it. Off the library until the manager or the MD restores it. */
export function deleteMedia(item: MediaItem, reason: string) {
  return runAction(async () => unwrap(await api.DELETE("/v1/cms/media/{asset_id}", { params: { path: { asset_id: item.id }, query: { reason: reason.trim() || null } } })), `${item.filename} deleted`, [MEDIA]);
}

export function restoreMedia(item: MediaItem) {
  return runAction(async () => unwrap(await api.POST("/v1/cms/media/{asset_id}/restore", { params: { path: { asset_id: item.id } } })), `${item.filename} restored`, [MEDIA]);
}

/** Alt text per language: what the image shows, for screen readers and search. */
export function saveAlt(item: MediaItem, alt: Record<string, string>) {
  return runAction(async () => unwrap(await api.PATCH("/v1/cms/media/{asset_id}", { params: { path: { asset_id: item.id } }, body: { alt } })), "Alt text saved", [MEDIA]);
}

/** #355 (19 Dec): a new file name (no folders); pages keep the file, it is the same asset. */
export function renameMedia(item: MediaItem, filename: string) {
  return runAction(async () => unwrap(await api.PATCH("/v1/cms/media/{asset_id}", { params: { path: { asset_id: item.id } }, body: { filename: filename.trim() } })), "File renamed", [MEDIA]);
}

/** #355: the files deleted from the library, newest first (manager / MD, who can restore them). */
export const useDeletedMedia = (canSee: boolean) => useApi(canSee ? `${MEDIA}:deleted` : null, async () => unwrap(await api.GET("/v1/cms/media/deleted")));

/** #355: which documents use a file (draft or live), and in which field, before it is deleted or replaced. */
export const useMediaUsage = (assetId: string | null) =>
  useApi(assetId ? `${MEDIA}:usage:${assetId}` : null, async () => unwrap(await api.GET("/v1/cms/media/{asset_id}/usage", { params: { path: { asset_id: assetId! } } })));

/** #355: every document whose key or text holds the words (2 to 100 characters), across all content types. */
export const useContentSearch = (text: string) => {
  const words = text.trim();
  return useApi(words.length >= 2 ? `cms:search:${words.toLowerCase()}` : null, async () => unwrap(await api.GET("/v1/cms/search", { params: { query: { q: words.slice(0, 100) } } })));
};

/** #355: one earlier version, to read it before restoring. */
export const useVersion = (collection: string, key: string, number: number | null) =>
  useApi(number ? `${docKey(collection, key)}:version:${number}` : null, async () => unwrap(await api.GET("/v1/cms/collections/{collection}/{key}/versions/{number}", { params: { path: { collection, key, number: number! } } })));
