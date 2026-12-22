"use client";

import { useState } from "react";
import { type Version, restoreVersion, useVersion, useVersions } from "@/lib/api/cms";
import { type Column, DataTable } from "@/components/DataTable";
import { Button, StatusPill } from "@/components/ui";
import { labelOf } from "@/components/editor/fieldRules";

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
    else for (const [key, child] of Object.entries(record)) flatten(child, path ? `${path} · ${labelOf(key)}` : labelOf(key), out);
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
function Comparison({ older, newer, olderLabel }: { older: Version; newer: Version; olderLabel?: string }) {
  const before = fieldsOf(older);
  const after = fieldsOf(newer);
  const rows: Difference[] = [...new Set([...before.keys(), ...after.keys()])].filter((field) => before.get(field) !== after.get(field)).map((field) => [field, before.get(field) ?? "—", after.get(field) ?? "—"]);
  const columns: Column<Difference>[] = [
    { label: "Field", cell: ([field]) => field, width: "28%", wrap: true },
    { label: olderLabel ?? (older.status === "draft" ? "Draft" : "Live"), cell: ([, value]) => value, width: "36%", wrap: true },
    { label: newer.status === "draft" ? "Draft" : "Live", cell: ([, , value]) => value, width: "36%", wrap: true },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={([field]) => field} minWidth={560} emptyText="No differences" />;
}

/** #355 (19 Dec): an earlier version against the current one (the draft, else the live version), fetched on click. */
function EarlierVersion({ collection, docKey, number, current }: { collection: string; docKey: string; number: number; current: Version }) {
  const { data: version, error } = useVersion(collection, docKey, number);
  if (error && !version) return <p className="text-xs text-neutral-500">Couldn’t load version {number}.</p>;
  if (!version) return <div className="h-16 animate-pulse rounded-2xl bg-neutral-100" />;
  return <Comparison older={version} newer={current} olderLabel={`Version ${number}`} />;
}

/**
 * Every version, newest first; an earlier one can be copied into the draft and published again. While a draft waits on
 * a live item, the two show side by side (only what changes). Older versions come without their content (the API's
 * list), so only the draft and the live version can be compared.
 */
export function VersionHistory({ collection, docKey, draft, live, onConfirm }: { collection: string; docKey: string; draft: Version | null; live: Version | null; onConfirm: (confirmation: Confirmation) => void }) {
  const { data: versions } = useVersions(collection, docKey);
  const [isComparing, setIsComparing] = useState(false);
  // The earlier version opened for comparison (one at a time).
  const [opened, setOpened] = useState<number | null>(null);
  const current = draft ?? live;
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
        <Button variant="secondary" onClick={() => setIsComparing((open) => !open)} aria-expanded={isComparing}>
          {isComparing ? "Hide Comparison" : "Compare The Draft With The Live Version"}
        </Button>
      )}
      {isComparing && draft && live && <Comparison older={live} newer={draft} />}
      <ul className="divide-y divide-dashed divide-neutral-200">
        {versions.map((version) => (
          <li key={`${version.number}-${version.status}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span>
              <span className="font-medium">Version {version.number}</span> <StatusPill status={version.status} />
            </span>
            {version.status !== "draft" && (
              <Button variant="secondary" onClick={() => restore(version.number)}>
                Restore Into Draft
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
