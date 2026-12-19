"use client";

import { Bold, Eye, Heading2, Heading3, Italic, Link2, List, ListOrdered, PenLine } from "lucide-react";
import { Fragment, type ReactNode, useRef, useState } from "react";
import { TEXTAREA } from "@/components/forms";

/**
 * #354 (19 Dec): the CMS's one rich-text format, a small Markdown the backend checks on save and the website draws:
 * paragraphs (a blank line), **bold**, *italic*, lists (- item, 1. item), headings ## and ###, and links
 * [label](target) to a site path, https://, mailto: or tel:. A field the backend marks "x-format": "rich-text" gets
 * this editor; plain text stays valid, so nothing saved before breaks. The check below repeats the backend's
 * (kx.cms._shared.richtext) so the editor sees the problem before Save; the backend still decides.
 */
const TAG = /<\s*\/?\s*[A-Za-z][^>]*>/;
const IMAGE = /!\[[^\]]*\]\(/;
const LINK = /\[([^\]\n]*)\]\(([^)\s]*)\)/g;
const SAFE_TARGET = /^(https?:\/\/\S+|\/\S*|mailto:\S+|tel:[+\d][\d\s-]*)$/;
const BAD_HEADING = /^(#|#{4,})\s/m;

/** Why the text is not in the format (null: it is). */
export function richTextProblem(text: unknown): string | null {
  if (typeof text !== "string" || text === "") return null;
  if (TAG.test(text)) return "No HTML: use bold, italic, lists, headings and links";
  if (IMAGE.test(text)) return "Pictures go in the media fields, not inside the text";
  for (const [, , target] of text.matchAll(LINK)) {
    if (!SAFE_TARGET.test(target)) return "A link goes to a site path (/contact), https://, mailto: or tel:";
  }
  if (BAD_HEADING.test(text)) return "Use ## or ### for a heading (the page title is the main heading)";
  return null;
}

type Edit = { before: string; after: string; placeholder: string; line?: boolean };
const EDITS: { label: string; icon: ReactNode; edit: Edit }[] = [
  { label: "Bold", icon: <Bold className="size-3.5" />, edit: { before: "**", after: "**", placeholder: "bold text" } },
  { label: "Italic", icon: <Italic className="size-3.5" />, edit: { before: "*", after: "*", placeholder: "italic text" } },
  { label: "Heading", icon: <Heading2 className="size-3.5" />, edit: { before: "## ", after: "", placeholder: "Heading", line: true } },
  { label: "Small heading", icon: <Heading3 className="size-3.5" />, edit: { before: "### ", after: "", placeholder: "Small heading", line: true } },
  { label: "Bulleted list", icon: <List className="size-3.5" />, edit: { before: "- ", after: "", placeholder: "List item", line: true } },
  { label: "Numbered list", icon: <ListOrdered className="size-3.5" />, edit: { before: "1. ", after: "", placeholder: "List item", line: true } },
  { label: "Link", icon: <Link2 className="size-3.5" />, edit: { before: "[", after: "](/contact)", placeholder: "link text" } },
];

export function RichTextField({ value, dir, placeholder, maxLength, onChange }: { value: string; dir?: "rtl"; placeholder?: string; maxLength?: number; onChange: (value: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [isPreview, setIsPreview] = useState(false);
  const problem = richTextProblem(value);

  // Wraps the selection (or a placeholder) in the marks; a line mark goes at the start of the line.
  const apply = ({ before, after, placeholder: word, line }: Edit) => {
    const field = area.current;
    const start = field?.selectionStart ?? value.length;
    const end = field?.selectionEnd ?? value.length;
    const chosen = value.slice(start, end) || word;
    const lineStart = line ? value.lastIndexOf("\n", start - 1) + 1 : start;
    const next = line
      ? `${value.slice(0, lineStart)}${before}${value.slice(lineStart, start)}${chosen}${value.slice(end)}`
      : `${value.slice(0, start)}${before}${chosen}${after}${value.slice(end)}`;
    onChange(next);
    const from = (line ? lineStart + before.length + (start - lineStart) : start + before.length);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(from, from + chosen.length);
    });
  };

  return (
    <span className="block">
      <span className="mb-1 flex flex-wrap items-center gap-1 px-1">
        {EDITS.map(({ label, icon, edit }) => (
          <button key={label} type="button" disabled={isPreview} onClick={() => apply(edit)} title={label} aria-label={label} className="press grid size-7 place-items-center rounded-full hover-white disabled:opacity-30">
            {icon}
          </button>
        ))}
        <button type="button" onClick={() => setIsPreview((on) => !on)} className="press ml-auto flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium hover-white">
          {isPreview ? <PenLine className="size-3.5" /> : <Eye className="size-3.5" />}
          {isPreview ? "Edit" : "Preview"}
        </button>
      </span>
      {isPreview ? (
        <span dir={dir} className={`${TEXTAREA} block min-h-16 space-y-2 text-sm`}>
          {value.trim() ? <RichText text={value} /> : <span className="text-neutral-400">Nothing written yet</span>}
        </span>
      ) : (
        <textarea ref={area} dir={dir} rows={3} value={value} placeholder={placeholder} maxLength={maxLength} aria-invalid={Boolean(problem)} onChange={(event) => onChange(event.target.value)} className={`${TEXTAREA} max-h-96 min-h-20 field-sizing-content ${problem ? "border-black ring-2 ring-black/20" : ""}`} />
      )}
      {problem ? <span className="mt-1 block px-1 text-xs font-medium text-black">{problem}</span> : <span className="mt-1 block px-1 text-[11px] text-neutral-400">**bold**, *italic*, ## heading, - list, [text](/page)</span>}
    </span>
  );
}

/** The preview: the same small Markdown the website draws, as React elements (never raw HTML). */
export function RichText({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/).filter((block) => block.trim());
  return (
    <>
      {blocks.map((block, index) => {
        const lines = block.split("\n");
        const heading = /^(#{2,3})\s+(.*)$/.exec(lines[0]);
        if (heading && lines.length === 1) return heading[1].length === 2 ? <strong key={index} className="block text-base">{inline(heading[2])}</strong> : <strong key={index} className="block">{inline(heading[2])}</strong>;
        if (lines.every((line) => /^\s*[-*]\s+/.test(line))) return <ul key={index} className="list-disc ps-5">{lines.map((line, i) => <li key={i}>{inline(line.replace(/^\s*[-*]\s+/, ""))}</li>)}</ul>;
        if (lines.every((line) => /^\s*\d+\.\s+/.test(line))) return <ol key={index} className="list-decimal ps-5">{lines.map((line, i) => <li key={i}>{inline(line.replace(/^\s*\d+\.\s+/, ""))}</li>)}</ol>;
        return <span key={index} className="block">{lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{inline(line)}</Fragment>)}</span>;
      })}
    </>
  );
}

/** Bold, italic and links inside one line. */
function inline(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  const token = /\*\*(?=\S)(.+?)(?<=\S)\*\*|(?<![\w*])\*(?=\S)(.+?)(?<=\S)\*(?![\w*])|\[([^\]\n]*)\]\(([^)\s]*)\)/g;
  let last = 0;
  for (const match of line.matchAll(token)) {
    const at = match.index ?? 0;
    if (at > last) out.push(line.slice(last, at));
    if (match[1] !== undefined) out.push(<strong key={at}>{match[1]}</strong>);
    else if (match[2] !== undefined) out.push(<em key={at}>{match[2]}</em>);
    else out.push(<span key={at} className="underline">{match[3] || match[4]}</span>);
    last = at + match[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}
