"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { INPUT } from "@/components/forms";

type Map = Record<string, unknown>;

/** The languages the AI and the website's search understand (CMS_API.md: synonyms in six languages). */
const LANGUAGES: [code: string, name: string][] = [
  ["en", "English"],
  ["ar", "Arabic"],
  ["hi", "Hindi"],
  ["ta", "Tamil"],
  ["zh", "Chinese"],
  ["si", "Sinhala"],
];

/** Words typed with commas; the text is kept as typed so a trailing comma doesn't vanish mid-word. */
function WordsInput({ label, words, dir, onChange }: { label: string; words: string[]; dir?: "rtl"; onChange: (words: string[]) => void }) {
  const [text, setText] = useState(words.join(", "));
  return (
    <input
      dir={dir}
      value={text}
      aria-label={label}
      placeholder="Words, separated by commas"
      onChange={(event) => {
        setText(event.target.value);
        onChange(event.target.value.split(",").map((word) => word.trim()).filter(Boolean));
      }}
      className={INPUT}
    />
  );
}

/**
 * CMS-FIELDS: an object with free keys. A word list per language (a family's synonyms: what visitors call it), or
 * name / value rows (the site theme: colours and fonts).
 */
export function MapField({ title, isWordLists, value, onChange }: { title: string; isWordLists: boolean; value: unknown; onChange: (value: Map) => void }) {
  const map = (value && typeof value === "object" ? value : {}) as Map;
  const [newKey, setNewKey] = useState("");

  if (isWordLists) {
    const extraCodes = Object.keys(map).filter((code) => !LANGUAGES.some(([known]) => known === code));
    return (
      <fieldset className="space-y-2 rounded-3xl border border-neutral-200 bg-white/40 p-4">
        <legend className="px-1 text-sm font-semibold">{title}</legend>
        <p className="px-1 text-xs text-neutral-500">The words visitors use for it, per language. The AI and the website&apos;s search use them.</p>
        {[...LANGUAGES, ...extraCodes.map((code): [string, string] => [code, code])].map(([code, name]) => (
          <label key={code} className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[6rem_1fr] sm:gap-3">
            <span className="px-1 text-xs text-neutral-500">{name}</span>
            <WordsInput label={`${title}: ${name}`} dir={code === "ar" ? "rtl" : undefined} words={Array.isArray(map[code]) ? (map[code] as string[]) : []} onChange={(words) => onChange({ ...map, [code]: words })} />
          </label>
        ))}
      </fieldset>
    );
  }

  const set = (key: string, text: string) => onChange({ ...map, [key]: text });
  const remove = (key: string) => onChange(Object.fromEntries(Object.entries(map).filter(([name]) => name !== key)));
  const add = () => {
    const key = newKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    if (!key || key in map) return;
    set(key, "");
    setNewKey("");
  };
  return (
    <fieldset className="space-y-2 rounded-3xl border border-neutral-200 bg-white/40 p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {Object.keys(map).length === 0 && <p className="px-1 text-xs text-neutral-400">Nothing set yet</p>}
      {Object.entries(map).map(([key, text]) => {
        const shown = typeof text === "string" ? text : "";
        const isColour = /colou?r/i.test(key) && shown.trim() !== "";
        return (
          <div key={key} className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[12rem_1fr_auto]">
            <span className="truncate px-1 text-xs text-neutral-500 max-sm:col-span-2">{key}</span>
            <span className="relative block">
              <input value={shown} aria-label={key} onChange={(event) => set(key, event.target.value)} className={`${INPUT} ${isColour ? "pr-11" : ""}`} />
              {isColour && <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-6 -translate-y-1/2 rounded-full border border-black/10 shadow-inner" style={{ background: shown.trim() }} />}
            </span>
            <button type="button" onClick={() => remove(key)} aria-label={`Remove ${key}`} className="press grid size-8 place-items-center rounded-full hover:bg-black/5">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input value={newKey} onChange={(event) => setNewKey(event.target.value)} onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), add())} placeholder="New name, e.g. colour_primary" aria-label={`New ${title} name`} className={`${INPUT} max-w-64`} />
        <button type="button" onClick={add} disabled={!newKey.trim()} className="press flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-neutral-600 hover:bg-black/5 hover:text-black disabled:opacity-40">
          <Plus className="size-3.5" /> Add
        </button>
      </div>
    </fieldset>
  );
}
