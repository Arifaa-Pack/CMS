"use client";

import { X } from "lucide-react";
import { Dropdown } from "@/components/Dropdown";
import { INPUT } from "@/components/forms";
import { useDocuments } from "@/lib/api/cms";

/**
 * Team review (19 Dec): a field that holds another item's key (a product's family, an industry's product kit, an FAQ's
 * page) is picked by name from that type's items instead of typed. The same key is saved as before; a key that isn't in
 * the list (or while the list loads) stays, so nothing is lost.
 */
function useChoices(target: string) {
  const { data: documents } = useDocuments(target);
  const options = (documents ?? []).map((document) => ({ value: document.key, label: document.title }));
  const labelOf = (key: string) => options.find((option) => option.value === key)?.label ?? key;
  return { options, labelOf };
}

/** The website address of a page: the home page is "/", any other its key (e.g. /about). */
const pagePath = (key: string) => (key === "home" ? "/" : `/${key}`);

/** Team review (19 Dec): a link field takes a typed address, or a site page picked from the list. */
export function LinkInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const { options } = useChoices("pages");
  return (
    <span className="flex flex-wrap gap-2 sm:flex-nowrap">
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder="/page or https://…" aria-label={label} className={`${INPUT} min-w-0 flex-1`} />
      {options.length > 0 && (
        <Dropdown label={`${label}: site page`} value="" searchable={options.length > 8} options={[{ value: "", label: "Site page" }, ...options.map((option) => ({ value: pagePath(option.value), label: option.label }))]} onChange={(path) => path && onChange(path)} className={`${INPUT} w-auto shrink-0 font-semibold`} />
      )}
    </span>
  );
}

/** One key. */
export function ReferenceSelect({ label, target, value, onChange }: { label: string; target: string; value: unknown; onChange: (value: string | undefined) => void }) {
  const { options, labelOf } = useChoices(target);
  const current = typeof value === "string" ? value : "";
  const isKnown = options.some((option) => option.value === current);
  return (
    <Dropdown
      label={label}
      value={current}
      searchable={options.length > 8}
      options={[{ value: "", label: "Not set" }, ...(current && !isKnown ? [{ value: current, label: labelOf(current) }] : []), ...options]}
      onChange={(next) => onChange(next || undefined)}
      className={INPUT}
    />
  );
}

/** A list of keys: the chosen items as pills, and a picker to add one more. */
export function ReferenceList({ label, target, value, onChange }: { label: string; target: string; value: unknown; onChange: (value: string[]) => void }) {
  const { options, labelOf } = useChoices(target);
  const keys = Array.isArray(value) ? value.filter((key): key is string => typeof key === "string" && key !== "") : [];
  const remaining = options.filter((option) => !keys.includes(option.value));
  return (
    <div className="space-y-2">
      {keys.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {keys.map((key) => (
            <li key={key} className="flex items-center gap-1 rounded-full border border-neutral-300 bg-white py-1 pr-1 pl-3 text-sm font-medium">
              {labelOf(key)}
              <button type="button" onClick={() => onChange(keys.filter((other) => other !== key))} aria-label={`Remove ${labelOf(key)}`} className="press grid size-6 place-items-center rounded-full hover-white">
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {remaining.length > 0 && (
        <Dropdown label={label} value="" searchable={remaining.length > 8} options={[{ value: "", label: "Add…" }, ...remaining]} onChange={(next) => next && onChange([...keys, next])} className={INPUT} />
      )}
    </div>
  );
}
