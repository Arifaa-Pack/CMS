"use client";

import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { FIELD_LABEL, INPUT, TEXTAREA } from "@/components/forms";
import { MapField } from "@/components/editor/MapField";
import { MediaField, mediaKindOf } from "@/components/editor/MediaField";
import { Dropdown } from "@/components/Dropdown";
import { DatePicker } from "@/components/DatePicker";
import { LinkInput, ReferenceList, ReferenceSelect } from "@/components/editor/ReferencePicker";
import { formatError, formatRuleOf, isAdvanced, referenceOf } from "@/components/editor/fieldRules";

/**
 * Draws an edit form from a content type's JSON Schema (GET /v1/cms/collections), so a new field or type on the
 * backend needs no code here. English is the full document; on the Arabic tab only text is translated (codes,
 * numbers and media are shared, CMS_API.md §2), lists follow the English items one by one, and an empty Arabic
 * field falls back to English.
 */
export type JsonSchema = {
  type?: string | string[];
  title?: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  /** An object with free keys (a family's synonyms per language, the site theme). */
  additionalProperties?: JsonSchema | boolean;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  format?: string;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  $ref?: string;
  $defs?: Record<string, JsonSchema>;
  definitions?: Record<string, JsonSchema>;
};
export type Lang = "en" | "ar";
type Value = unknown;

export interface Ctx {
  root: JsonSchema;
  lang: Lang;
  /** The content type being edited (some fields get a better picker on one type). */
  collection?: string;
  /** Every content type's name: a field named after one picks from its items. */
  collections?: string[];
  /** Manager / MD: the technical fields show, folded under "Advanced". */
  canSeeAdvanced?: boolean;
}

const LONG_TEXT = 200;
/** A link is one line, however long it may be. */
export const isLink = (name: string, schema: JsonSchema) => /(^|_)(link|url|href)$/.test(name) || schema.format === "uri";
export const humanize = (key: string) => key.replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());

/** Follows $ref (to $defs / definitions) and takes the non-null branch of anyOf / oneOf. */
export function resolve(schema: JsonSchema | undefined, root: JsonSchema): JsonSchema {
  let node = schema ?? {};
  for (let depth = 0; depth < 10; depth++) {
    if (node.$ref) {
      const name = node.$ref.split("/").pop() ?? "";
      node = { ...(root.$defs?.[name] ?? root.definitions?.[name] ?? {}), title: node.title ?? root.$defs?.[name]?.title, description: node.description };
    } else if (node.anyOf || node.oneOf) {
      const branch = (node.anyOf ?? node.oneOf)!.find((option) => option.type !== "null") ?? {};
      node = { ...branch, title: node.title ?? branch.title, description: node.description ?? branch.description };
    } else break;
  }
  return node;
}

export const typeOf = (schema: JsonSchema) => (Array.isArray(schema.type) ? schema.type.find((type) => type !== "null") : schema.type) ?? (schema.properties ? "object" : "string");
/** A MediaRef: {asset_id} from the library or {url} for an outside link. */
export const isMedia = (schema: JsonSchema) => typeOf(schema) === "object" && Boolean(schema.properties?.asset_id);
/** Fields that hold words someone could translate (anything else is shared between languages). */
const isTranslatable = (schema: JsonSchema, root: JsonSchema): boolean => {
  const node = resolve(schema, root);
  const type = typeOf(node);
  if (type === "string") return !node.enum && node.format !== "date" && node.format !== "date-time" && node.format !== "uri";
  if (type === "array") return isTranslatable(node.items ?? {}, root);
  if (type === "object") return !isMedia(node) && Object.values(node.properties ?? {}).some((child) => isTranslatable(child, root));
  return false;
};

function Label({ title, required, hint, flag }: { title: string; required?: boolean; hint?: string; flag?: string }) {
  return (
    <span className={`mb-1.5 block px-1 ${FIELD_LABEL}`}>
      {title}
      {required && <span className="text-black"> *</span>}
      {flag && <span className="ml-2 rounded-full border border-black px-2 py-0.5 text-[10px] tracking-normal normal-case">{flag}</span>}
      {hint && <span className="block text-[11px] font-normal tracking-normal text-neutral-400 normal-case">{hint}</span>}
    </span>
  );
}

function Shared() {
  return <p className="px-1 text-xs text-neutral-400">Same as English (shared)</p>;
}

/** One field of any kind: text, number, switch, choice, date, media, group or list. */
function Field({ name, schema: raw, value, english, required, ctx, onChange }: { name: string; schema: JsonSchema; value: Value; english: Value; required?: boolean; ctx: Ctx; onChange: (value: Value) => void }) {
  const schema = resolve(raw, ctx.root);
  const type = typeOf(schema);
  // The section id warning is shown once, as the hint under the label.
  const title = name === "section_id" ? "Section id" : schema.title || humanize(name);
  const isArabic = ctx.lang === "ar";
  const rtl = isArabic ? "rtl" : undefined;
  // A section id that was already set is read-only: the website and the AI use it.
  const [wasSet] = useState(() => typeof value === "string" && value !== "");

  const isKeyList = type === "array" && typeOf(resolve(schema.items, ctx.root)) === "string";
  const target = type === "string" || isKeyList ? referenceOf(name, schema, ctx.collections ?? [], ctx.collection) : null;
  if (target || (isArabic && name === "section_id")) {
    const label = title.replace(/\s*\(keys?\)/i, "");
    return (
      <div>
        <Label title={label} required={required && !isArabic} />
        {isArabic ? <Shared /> : isKeyList ? <ReferenceList label={label} target={target!} value={value} onChange={onChange} /> : <ReferenceSelect label={label} target={target!} value={value} onChange={onChange} />}
      </div>
    );
  }
  if (isMedia(schema)) return isArabic ? <div><Label title={title} /><Shared /></div> : <MediaField title={title} kind={mediaKindOf(name, title)} value={value as Record<string, string> | null} onChange={onChange} />;
  // CMS-FIELDS: free keys. Every language is in the one map, so the Arabic tab shares it.
  if (type === "object" && !schema.properties && typeof schema.additionalProperties === "object") {
    if (isArabic) return <div><Label title={title} /><Shared /></div>;
    const values = resolve(schema.additionalProperties, ctx.root);
    return <MapField title={title} isWordLists={typeOf(values) === "array"} value={value} onChange={onChange} />;
  }
  if (type === "object") return <Group title={title} schema={schema} value={value} english={english} ctx={ctx} onChange={onChange} />;
  if (type === "array") return <List name={name} title={title} schema={schema} value={value} english={english} ctx={ctx} onChange={onChange} />;
  if (isArabic && !isTranslatable(schema, ctx.root)) {
    return (
      <div>
        <Label title={title} />
        <Shared />
      </div>
    );
  }

  if (type === "boolean") {
    return (
      <label className="flex cursor-pointer items-center gap-3 px-1 py-2 text-sm">
        <button type="button" role="switch" aria-checked={Boolean(value)} onClick={() => onChange(!value)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300 ${value ? "bg-black" : "bg-neutral-300"}`}>
          <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-300 ${value ? "translate-x-5" : ""}`} />
        </button>
        {title}
      </label>
    );
  }
  if (schema.enum) {
    return (
      <label className="block">
        <Label title={title} required={required} />
        <Dropdown
          label={title}
          value={String(value ?? "")}
          options={[{ value: "", label: "Not set" }, ...schema.enum.map((option) => ({ value: String(option), label: humanize(String(option)) }))]}
          onChange={(next) => onChange(next || undefined)}
          className={INPUT}
        />
      </label>
    );
  }
  if (type === "integer" || type === "number") {
    return (
      <label className="block">
        <Label title={title} required={required} />
        <input type="number" step={type === "integer" ? 1 : "any"} min={schema.minimum} max={schema.maximum} value={value === undefined || value === null ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? undefined : Number(event.target.value))} className={INPUT} />
      </label>
    );
  }
  const placeholder = isArabic && typeof english === "string" ? english : undefined;
  // D55: a section's id is the page's DOM id and the id the AI scrolls to; renaming it breaks the website.
  const hint = name === "section_id" ? "The website and the AI use this id: don't rename it" : schema.description;
  const isLong = (schema.maxLength ?? 0) > LONG_TEXT && !isLink(name, schema);
  const text = typeof value === "string" ? value : "";
  const isColour = /colou?r$/i.test(name) && text.trim() !== "";
  const problem = formatError(name, schema, value);
  // Team review (19 Dec): English text with no Arabic yet is marked on the Arabic tab.
  const isNotTranslated = isArabic && !isCode(name, schema) && typeof english === "string" && english.trim() !== "" && text.trim() === "";
  const isLocked = name === "section_id" && wasSet;
  if (schema.format === "date") {
    return (
      <div>
        <Label title={title} required={required} hint={hint} />
        <DatePicker label={title} value={text} onChange={(next) => onChange(next || undefined)} className={INPUT} />
      </div>
    );
  }
  return (
    <label className="block">
      <Label title={title} required={required && !isArabic} hint={hint} flag={isNotTranslated ? "Not translated" : undefined} />
      {isLink(name, schema) && !isArabic ? (
        <LinkInput label={title} value={text} onChange={onChange} />
      ) : isLong ? (
        <textarea dir={rtl} rows={2} value={text} placeholder={placeholder} maxLength={schema.maxLength} onChange={(event) => onChange(event.target.value)} className={`${TEXTAREA} max-h-80 min-h-16 field-sizing-content`} />
      ) : (
        <span className="relative block">
          <input dir={rtl} value={text} readOnly={isLocked} placeholder={placeholder} maxLength={schema.maxLength} aria-invalid={Boolean(problem)} onChange={(event) => onChange(event.target.value)} className={`${INPUT} ${isColour ? "pr-11" : ""} ${problem ? "border-black ring-2 ring-black/20" : ""} ${isLocked ? "cursor-not-allowed text-neutral-500" : ""}`} />
          {/* A colour code shows its colour; an unknown code just leaves the dot empty. */}
          {isColour && <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-6 -translate-y-1/2 rounded-full border border-black/10 shadow-inner" style={{ background: text.trim() || undefined }} />}
        </span>
      )}
      {problem && <span className="mt-1 block px-1 text-xs font-medium text-black">{problem}</span>}
    </label>
  );
}

/** The fields of an object; nested groups fold so long documents stay readable. Technical fields go last, folded
 * under "Advanced", for the manager and the MD only (team review, 19 Dec); everyone else doesn't see them. */
export function Fields({ schema, value, english, ctx, onChange }: { schema: JsonSchema; value: Value; english: Value; ctx: Ctx; onChange: (value: Value) => void }) {
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const record = (value && typeof value === "object" ? value : {}) as Record<string, Value>;
  const englishRecord = (english && typeof english === "object" ? english : {}) as Record<string, Value>;
  const field = (name: string, child: JsonSchema) => <Field name={name} schema={child} value={record[name]} english={englishRecord[name]} required={schema.required?.includes(name)} ctx={ctx} onChange={(next) => onChange({ ...record, [name]: next })} />;
  const entries = Object.entries(schema.properties ?? {});
  // A new section still needs its id, so an empty one stays with the other fields.
  const isTechnical = ([name, child]: [string, JsonSchema]) => isAdvanced(name, resolve(child, ctx.root), ctx.collection) && !(name === "section_id" && !englishRecord[name]);
  const advanced = ctx.canSeeAdvanced ? entries.filter(isTechnical) : [];

  const grid = (list: [string, JsonSchema][]) => {
    // Switches that follow each other share one row (e.g. Oven · Microwave · Freezer safe); a phone stacks them.
    const rows: [string, JsonSchema][][] = [];
    for (const entry of list) {
      const previous = rows.at(-1);
      const isSwitch = typeOf(resolve(entry[1], ctx.root)) === "boolean";
      if (isSwitch && previous && typeOf(resolve(previous[0][1], ctx.root)) === "boolean") previous.push(entry);
      else rows.push([entry]);
    }
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {rows.map((row) => {
          const [name, child] = row[0];
          if (row.length > 1) {
            return (
              <div key={name} className="flex flex-col gap-x-10 md:col-span-2 md:flex-row md:flex-wrap">
                {row.map(([switchName, switchSchema]) => <div key={switchName}>{field(switchName, switchSchema)}</div>)}
              </div>
            );
          }
          const node = resolve(child, ctx.root);
          const isWide = ["object", "array"].includes(typeOf(node)) || ((node.maxLength ?? 0) > LONG_TEXT && !isLink(name, node));
          return (
            <div key={name} className={isWide ? "md:col-span-2" : undefined}>
              {field(name, child)}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {grid(entries.filter((entry) => !isTechnical(entry)))}
      {advanced.length > 0 && (
        <fieldset className="rounded-3xl border border-dashed border-neutral-300 p-4">
          <button type="button" onClick={() => setIsAdvancedOpen((open) => !open)} aria-expanded={isAdvancedOpen} className={`press flex w-full items-center justify-between gap-2 text-left ${FIELD_LABEL}`}>
            Advanced (admin only)
            <ChevronDown className={`size-4 transition-transform duration-300 ${isAdvancedOpen ? "" : "-rotate-90"}`} />
          </button>
          {isAdvancedOpen && <div className="pt-4">{grid(advanced)}</div>}
        </fieldset>
      )}
    </div>
  );
}

function Group({ title, schema, value, english, ctx, onChange }: { title: string; schema: JsonSchema; value: Value; english: Value; ctx: Ctx; onChange: (value: Value) => void }) {
  // Folded until clicked, so a long document opens short.
  const [isOpen, setIsOpen] = useState(false);
  return (
    <fieldset className="rounded-3xl border border-neutral-200 bg-white/40 p-4">
      <button type="button" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen} className={`press flex w-full items-center justify-between gap-2 text-left ${FIELD_LABEL}`}>
        {title}
        <ChevronDown className={`size-4 transition-transform duration-300 ${isOpen ? "" : "-rotate-90"}`} />
      </button>
      {isOpen && (
        <div className="pt-3">
          <Fields schema={schema} value={value} english={english} ctx={ctx} onChange={onChange} />
        </div>
      )}
    </fieldset>
  );
}

/** Repeatable items. In Arabic the list follows the English items (translated one by one). */
function List({ name, title, schema, value, english, ctx, onChange }: { name: string; title: string; schema: JsonSchema; value: Value; english: Value; ctx: Ctx; onChange: (value: Value) => void }) {
  const itemSchema = resolve(schema.items, ctx.root);
  const items = Array.isArray(value) ? [...value] : [];
  const englishItems = Array.isArray(english) ? english : [];
  const isPrimitive = !["object", "array"].includes(typeOf(itemSchema)) && !isMedia(itemSchema);
  // Arabic lists of objects mirror the English items; a list of plain words (e.g. synonyms) is its own per language.
  const followsEnglish = ctx.lang === "ar" && !isPrimitive;
  // Opened item cards (by position); every item starts folded and opens on click.
  const [opened, setOpened] = useState<Set<number>>(() => new Set());
  if (ctx.lang === "ar" && !isTranslatable(schema, ctx.root)) {
    return (
      <div>
        <Label title={title} />
        <Shared />
      </div>
    );
  }
  const count = followsEnglish ? englishItems.length : items.length;
  const toggle = (index: number) =>
    setOpened((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  const set = (index: number, next: Value) => onChange(Object.assign(Array.from({ length: Math.max(items.length, index + 1) }, (_, i) => items[i] ?? (isPrimitive ? "" : {})), { [index]: next }));
  const move = (from: number, to: number) => {
    const next = [...items];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  };
  const itemTitle = (index: number) => {
    const source = (englishItems[index] ?? items[index]) as Record<string, unknown> | undefined;
    const label = source && typeof source === "object" ? source.heading ?? source.title ?? source.name ?? source.question ?? source.label ?? source.section_id : undefined;
    return `${itemSchema.title || "Item"} ${index + 1}${label ? ` · ${String(label)}` : ""}`;
  };

  const controls = (index: number) => (
    <>
      <button type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label="Move up" className="press grid size-8 place-items-center rounded-full hover-white disabled:opacity-30">
        <ArrowUp className="size-3.5" />
      </button>
      <button type="button" disabled={index === count - 1} onClick={() => move(index, index + 1)} aria-label="Move down" className="press grid size-8 place-items-center rounded-full hover-white disabled:opacity-30">
        <ArrowDown className="size-3.5" />
      </button>
      <button type="button" onClick={() => onChange(items.filter((_, i) => i !== index))} aria-label="Remove" className="press grid size-8 place-items-center rounded-full hover-white">
        <Trash2 className="size-3.5" />
      </button>
    </>
  );

  return (
    <div className="space-y-2">
      <Label title={title} />
      {count === 0 && followsEnglish && <p className="px-1 text-xs text-neutral-400">Add items in English first</p>}
      {Array.from({ length: count }, (_, index) =>
        // A photo or file is its own box: no title, no fold, and its order buttons sit beside Change and Link.
        isMedia(itemSchema) ? (
          <MediaField key={index} title={itemTitle(index)} kind={mediaKindOf(name, title)} showTitle={false} value={items[index] as Record<string, string> | null} onChange={(next) => set(index, next)} actions={controls(index)} />
        ) : (
        <div key={index} className={isPrimitive ? "flex items-center gap-2" : "rounded-3xl border border-neutral-200 bg-white/50 p-4"}>
          {!isPrimitive && (
            <button type="button" onClick={() => toggle(index)} aria-expanded={opened.has(index)} className={`flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-semibold ${opened.has(index) ? "mb-3" : ""}`}>
              <span className="min-w-0 truncate">{itemTitle(index)}</span>
              <ChevronDown className={`size-4 shrink-0 transition-transform duration-300 ${!opened.has(index) ? "-rotate-90" : ""}`} />
            </button>
          )}
          <div className={isPrimitive ? "min-w-0 flex-1 md:w-[calc(50%-0.5rem)] md:flex-none" : !opened.has(index) ? "hidden" : ""}>
            {isPrimitive ? (
              <>
                <input dir={ctx.lang === "ar" ? "rtl" : undefined} value={String(items[index] ?? "")} maxLength={itemSchema.maxLength} aria-invalid={Boolean(formatError(name, itemSchema, items[index]))} onChange={(event) => set(index, event.target.value)} aria-label={`${title} ${index + 1}`} className={`${INPUT} ${formatError(name, itemSchema, items[index]) ? "border-black ring-2 ring-black/20" : ""}`} />
                {formatError(name, itemSchema, items[index]) && <span className="mt-1 block px-1 text-xs font-medium text-black">{formatError(name, itemSchema, items[index])}</span>}
              </>
            ) : (
              <Fields schema={itemSchema} value={items[index]} english={englishItems[index]} ctx={ctx} onChange={(next) => set(index, next)} />
            )}
          </div>
          {!followsEnglish && (
            <div className={`flex gap-1 ${isPrimitive ? "" : "mt-3 justify-end border-t border-dashed border-neutral-200 pt-3"} ${!isPrimitive && !opened.has(index) ? "hidden" : ""}`}>{controls(index)}</div>
          )}
        </div>
        ),
      )}
      {!followsEnglish && (
        <button type="button" onClick={() => (onChange([...items, isPrimitive ? "" : isMedia(itemSchema) ? null : {}]), setOpened((current) => new Set(current).add(items.length)))} className="press flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-neutral-600 hover-white hover:text-black">
          <Plus className="size-3.5" /> Add {(itemSchema.title || "item").toLowerCase()}
        </button>
      )}
    </div>
  );
}

/** Text that is never translated: links, paths, colours, times and section ids. */
const isCode = (name: string, schema: JsonSchema) => name === "section_id" || isLink(name, schema) || Boolean(formatRuleOf(name, schema));

/**
 * Team review (19 Dec): whether English text in this part has no Arabic yet. Codes, picked keys, technical fields and
 * word lists (each language has its own) don't count.
 */
export function hasUntranslated(raw: JsonSchema, en: Value, ar: Value, ctx: Ctx, name = ""): boolean {
  const node = resolve(raw, ctx.root);
  const type = typeOf(node);
  if (name && (isAdvanced(name, node, ctx.collection) || referenceOf(name, node, ctx.collections ?? [], ctx.collection))) return false;
  if (type === "string") return isTranslatable(node, ctx.root) && !isCode(name, node) && typeof en === "string" && en.trim() !== "" && !(typeof ar === "string" && ar.trim() !== "");
  if (type === "array" && Array.isArray(en) && typeOf(resolve(node.items, ctx.root)) === "object") return en.some((item, index) => hasUntranslated(node.items ?? {}, item, Array.isArray(ar) ? ar[index] : undefined, ctx));
  if (type === "object" && node.properties && en && typeof en === "object") {
    const arRecord = (ar && typeof ar === "object" ? ar : {}) as Record<string, Value>;
    return Object.entries(node.properties).some(([key, child]) => hasUntranslated(child, (en as Record<string, Value>)[key], arRecord[key], ctx, key));
  }
  return false;
}

/** The fields whose value breaks its format (colour code, path, time, date), by title: saving waits until they're fixed. */
export function formatProblems(raw: JsonSchema, value: Value, root: JsonSchema, name = ""): string[] {
  const node = resolve(raw, root);
  const type = typeOf(node);
  if (type === "object" && node.properties && value && typeof value === "object") return Object.entries(node.properties).flatMap(([key, child]) => formatProblems(child, (value as Record<string, Value>)[key], root, key));
  if (type === "array" && Array.isArray(value)) return value.flatMap((item) => formatProblems(node.items ?? {}, item, root, name));
  return formatError(name, node, value) ? [node.title || humanize(name)] : [];
}

/** Drops empty text and empty groups, so a cleared field is removed (Arabic then falls back to English). */
export function prune(value: Value): Value {
  if (typeof value === "string") return value.trim() === "" ? undefined : value;
  if (Array.isArray(value)) return value.map((item) => prune(item) ?? (typeof item === "object" ? {} : null)).filter((item) => item !== null);
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([key, child]) => [key, prune(child)] as const).filter(([, child]) => child !== undefined && !(typeof child === "object" && child !== null && !Array.isArray(child) && Object.keys(child).length === 0));
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}
