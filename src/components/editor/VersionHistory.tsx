"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { type Version, authorLabel, restoreVersion, useVersions } from "@/lib/api/cms";
import { type Column, DataTable } from "@/components/DataTable";
import { StatusPill } from "@/components/ui";
import { humanize } from "@/components/editor/SchemaForm";
import { formatWhen } from "@/lib/format";

/** An action that can't be taken back in one click: what it does, and its button. */
export interface Confirmation {
  text: string;
  detail?: string;
  label: string;
  run: () => Promise<unknown>;
}

/** Every stored value as one line per field: "Sections 2 · Heading" → "Our factory". A file is "File". */
function flatten(value: unknown, path: string, out: Map<string, string>) {
  if (value === null || value === undefined || value === "") return out;
  if (Array.isArray(value)) value.forEach((item, index) => flatten(item, `${path} ${index + 1}`, out));
  else if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("asset_id" in record || ("url" in record && Object.keys(record).length === 1)) out.set(path, String(record.url ?? "File"));
    else for (const [key, child] of Object.entries(record)) flatten(child, path ? `${path} · ${humanize(key)}` : humanize(key), out);
  } else out.set(path, typeof value === "boolean" ? (value ? "Yes" : "No") : String(value));
  return out;
}

/** Both languages of a version, field by field (Arabic marked). */
const fieldsOf = (version: Version) => {
  const data = version.data as { en?: unknown; ar?: unknown };
  return flatten(data.ar, "Arabic", flatten(data.en, "", new Map()));
};

type Difference = [field: string, older: string, newer: string];

/** Team review (19 Dec): two versions side by side (live and draft), only the fields that differ. */
function Comparison({ older, newer }: { older: Version; newer: Version }) {
  const before = fieldsOf(older);
  const after = fieldsOf(newer);
  const rows: Difference[] = [...new Set([...before.keys(), ...after.keys()])].filter((field) => before.get(field) !== after.get(field)).map((field) => [field, before.get(field) ?? "—", after.get(field) ?? "—"]);
  const columns: Column<Difference>[] = [
    { label: "Field", cell: ([field]) => field, width: "28%", wrap: true },
    { label: older.status === "draft" ? "Draft" : "Live", cell: ([, value]) => value, width: "36%", wrap: true },
    { label: newer.status === "draft" ? "Draft" : "Live", cell: ([, , value]) => value, width: "36%", wrap: true },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={([field]) => field} minWidth={560} emptyText="No differences" />;
}

/**
 * Every version, newest first; an earlier one can be copied into the draft and published again. While a draft waits on
 * a live item, the two show side by side (only what changes). Older versions come without their content (the API's
 * list), so only the draft and the live version can be compared.
 */
export function VersionHistory({ collection, docKey, draft, live, onConfirm }: { collection: string; docKey: string; draft: Version | null; live: Version | null; onConfirm: (confirmation: Confirmation) => void }) {
  const { data: versions } = useVersions(collection, docKey);
  const [isComparing, setIsComparing] = useState(false);
  // Restoring replaces the current draft, so that case asks first.
  const restore = (number: number) => {
    const run = () => restoreVersion(collection, docKey, number);
    if (draft) onConfirm({ text: `Restore version ${number}?`, detail: "It replaces the current draft.", label: "Restore", run });
    else void run();
  };
  if (!versions) return <div className="h-16 animate-pulse rounded-2xl bg-neutral-100" />;
  return (
    <div className="space-y-4">
      {draft && live && (
        <button type="button" onClick={() => setIsComparing((open) => !open)} aria-expanded={isComparing} className="press flex h-9 items-center rounded-full border border-neutral-300 bg-white/70 px-4 text-sm font-medium hover:border-black">
          {isComparing ? "Hide comparison" : "Compare the draft with the live version"}
        </button>
      )}
      {isComparing && draft && live && <Comparison older={live} newer={draft} />}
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
    </div>
  );
}
