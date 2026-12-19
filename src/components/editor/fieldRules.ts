/**
 * Team review (19 Dec), what the schema doesn't say yet: which fields are technical (shown to the manager and the MD
 * only), which hold another item's key (a picker instead of typing), the formats checked before saving, and readable
 * names for raw field names.
 * A field the backend marks "x-admin": true is technical too, so the backend can take this list over.
 */
import type { JsonSchema } from "@/components/editor/SchemaForm";

export const humanize = (key: string) => key.replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());

/** Readable names for short or raw field names ("Moq text", "Qty"); they win over the schema's title. */
const LABELS: Record<string, string> = {
  moq: "Minimum order", moq_text: "Minimum order", min_qty: "Minimum quantity", max_qty: "Maximum quantity",
  pcs: "Pieces", carton_qty: "Units per carton", ref: "Reference",
  seo: "SEO", faqs: "FAQs", erp_match: "ERP match words", section_id: "Section id",
  site_url: "Website address", lat: "Latitude", lng: "Longitude",
};
export const labelOf = (name: string, schema?: JsonSchema) => LABELS[name] ?? (schema?.title || humanize(name));

/** Technical fields on every content type (by field name). */
const ADVANCED = new Set([
  "design_id", "kind", "data", "keywords", "section_id",
  "erp_match", "legacy_paths",
  "canonical", "noindex", "in_sitemap", "key_facts",
  "clip", "accent_colour", "accent_color",
  "theme", "site_url", "website_url", "product_pages",
  "timezone", "days", "opens", "closes",
  "lat", "lng",
  "sample",
]);
/** Technical on one type only: an industry keeps its name and trade. */
const ADVANCED_IN: Record<string, string[]> = { industries: ["label", "short", "short_name"] };

export const isAdvanced = (name: string, schema: JsonSchema, collection?: string) =>
  Boolean(schema["x-admin"]) || ADVANCED.has(name) || Boolean(collection && ADVANCED_IN[collection]?.includes(name));

/** Field names that hold keys of a type with another name. */
const REFERENCE_ALIASES: Record<string, string> = { product_kit: "products", kit: "products", packaging: "products" };

/** The content type a field points to, when its name is that type's name (family → families), else null. */
export function referenceOf(name: string, schema: JsonSchema, collections: string[], current?: string): string | null {
  if (schema.enum || schema.format) return null;
  const base = name.replace(/_(keys?|ids?)$/, "");
  const target = REFERENCE_ALIASES[base] ?? collections.find((collection) => [base, `${base}s`, base.replace(/y$/, "ies")].includes(collection));
  return target && target !== current && collections.includes(target) ? target : null;
}

interface FormatRule {
  test: RegExp;
  message: string;
}

const COLOUR: FormatRule = { test: /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i, message: "A colour code like #1A1A1A" };
const PATH: FormatRule = { test: /^\/\S*$/, message: "A path that starts with /, no spaces" };
const TIME: FormatRule = { test: /^([01]\d|2[0-3]):[0-5]\d$/, message: "A time like 09:30" };
const DATE: FormatRule = { test: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, message: "A date like 2026-12-31" };

/** The format a text field must have, from its name or its schema format; null for free text. */
export function formatRuleOf(name: string, schema: JsonSchema): FormatRule | null {
  // The backend's x-format (#353) comes first; the names below cover fields it doesn't mark.
  const hint = schema["x-format"];
  if (hint === "date" || schema.format === "date") return DATE;
  if (hint === "time" || schema.format === "time" || /(^|_)(time|opens|closes)$/.test(name)) return TIME;
  if (hint === "color" || /colou?r$/.test(name)) return COLOUR;
  if (hint === "path" || /(^|_)paths?$/.test(name)) return PATH;
  return null;
}

/** The message for a value that breaks its format (an empty field is fine). */
export const formatError = (name: string, schema: JsonSchema, value: unknown) => {
  const rule = formatRuleOf(name, schema);
  return rule && typeof value === "string" && value.trim() !== "" && !rule.test.test(value.trim()) ? rule.message : null;
};
