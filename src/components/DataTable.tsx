"use client";

import { Fragment, type ReactNode } from "react";
import { ArrowRight, Pencil, Search, SearchX } from "lucide-react";
import { AccordionRow, PhoneAction, type PhoneDetailsContent, useOpenRow } from "@/components/PhoneAccordion";
import { CAPS_LABEL } from "@/components/ui";
import { PAGE_SIZE, Pagination, usePaging } from "@/components/Pagination";

export interface Column<Row> {
  label: string;
  /** Main line, then an optional small grey line under it. */
  cell: (row: Row) => ReactNode;
  sub?: (row: Row) => ReactNode;
  width?: string;
  alignRight?: boolean;
  /** A long value (e.g. an ERP category) wraps onto a second line instead of being cut with "…". */
  wrap?: boolean;
}

interface DataTableProps<Row> {
  rows: Row[];
  columns: Column<Row>[];
  rowKey: (row: Row) => string;
  onRowClick?: (row: Row) => void;
  /** The row whose details are open, shown highlighted. */
  activeKey?: string | null;
  minWidth?: number;
  emptyText?: string;
  /** On a phone or tablet, one card per row instead of a table that scrolls sideways. */
  mobileCard?: (row: Row) => ReactNode;
  /** The card has its own buttons (e.g. Restore), so it is a plain box, not one big button. */
  cardHasButtons?: boolean;
  /** Rows per page; longer lists get ‹ 1 2 3 › page tabs under them. */
  pageSize?: number;
  /** Keeps the page in this tab under this name, so back from a row opens the same page. */
  rememberPageAs?: string;
  /** Extra content opened under the active row (e.g. a buyer's deals), across the full width. */
  expanded?: (row: Row) => ReactNode;
  /**
   * Phone and tablet (as the CRM, 23 Dec): the one way every list opens there: a tap opens these facts and actions under
   * the row (PhoneAccordion), a second tap closes it; onRowClick then belongs to an action (e.g. Edit).
   */
  phoneDetails?: (row: Row) => PhoneDetailsContent;
  /**
   * The simple form of phoneDetails: the opened row lists the other columns (label and value), and the bottom right has
   * one button with this name ("Edit …" a pencil, else an arrow) that does what a row click does on a laptop.
   */
  phoneOpenLabel?: string;
}

/**
 * The one table look of the app (usability review, 18 Dec), shared by DataTable and the hand-built tables (price tiers,
 * quote lines, …): a white card, black bold capital headings, roomy rows with dashed lines and a white hover.
 */
// Usability review (18 Dec): a plain white card, so the headings (white too, to stay readable over scrolled rows)
// show no box or edge of their own.
export const TABLE_CARD = "panel [background:#fff] overflow-x-auto p-2";
/**
 * Usability review (18 Dec): a list table keeps its size however much it holds. Its columns are fixed (long text is
 * cut or wraps inside its column), and on a laptop / desktop it is at most 70% of the screen high: more rows scroll
 * inside it under headings that stay in place. Phones keep the page's own scroll.
 */
// 19 Dec (as the CRM): no top padding where it scrolls (the headings take that room instead), so rows never show above the headings.
export const TABLE_LIMITS = "scroll-thin lg:max-h-[70vh] lg:overflow-y-auto lg:pt-0 lg:[&_thead_th]:pt-5 [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-white";
export const TABLE_HEAD_ROW = `text-left ${CAPS_LABEL}`;
export const TABLE_TH = "px-4 py-3";
export const TABLE_TD = "px-4 py-3.5 align-middle";
export const TABLE_BODY = "divide-y divide-dashed divide-neutral-200";

/** The list layout every records screen shares: fixed columns, a main line and a grey line per cell. */
export function DataTable<Row>({ rows, columns, rowKey, onRowClick, activeKey, minWidth = 720, emptyText = "Nothing here", mobileCard, cardHasButtons = false, pageSize = PAGE_SIZE, rememberPageAs, expanded, phoneDetails: customDetails, phoneOpenLabel }: DataTableProps<Row>) {
  const openRow = useOpenRow();
  const phoneDetails =
    customDetails ??
    (phoneOpenLabel === undefined
      ? undefined
      : (row: Row): PhoneDetailsContent => ({
          // The first column is the row's own name (the card shows it); a column with no heading holds buttons.
          facts: columns.slice(1).filter((column) => column.label).map((column) => [column.label, column.cell(row)]),
          actions: onRowClick && <PhoneAction icon={phoneOpenLabel.startsWith("Edit") ? Pencil : ArrowRight} label={phoneOpenLabel} onClick={() => onRowClick(row)} />,
        }));
  const paging = usePaging(rows, pageSize, rememberPageAs);
  if (rows.length === 0) {
    return (
      <div className="animate-enter panel flex flex-col items-center py-16 text-center">
        <SearchX className="size-6 text-neutral-400" />
        <p className="mt-3 font-medium">{emptyText}</p>
      </div>
    );
  }
  const table = (
    <div className={`animate-enter lift ${TABLE_CARD} ${TABLE_LIMITS} ${mobileCard ? "hidden lg:block" : ""}`}>
      <table className="table-hover w-full table-fixed text-sm" style={{ minWidth }}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.label} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          {/* Every table's headings in black bold capitals, like the reference (usability review, 18 Dec). */}
          <tr className={TABLE_HEAD_ROW}>
            {columns.map((column) => (
              <th key={column.label} scope="col" className={`${TABLE_TH} ${column.alignRight ? "text-right" : ""}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={TABLE_BODY}>
          {paging.pageItems.map((row) => {
            const key = rowKey(row);
            const opened = expanded && activeKey === key ? expanded(row) : null;
            return (
              <Fragment key={key}>
              <tr
                onClick={onRowClick && (() => onRowClick(row))}
                className={onRowClick ? "cursor-pointer" : undefined}
              >
                {columns.map((column) => {
                  const value = column.cell(row);
                  return (
                  <td
                    key={column.label}
                    className={`${TABLE_TD} ${activeKey === key ? "bg-white" : ""} ${column.alignRight ? "text-right" : ""}`}
                  >
                    {/* A text cut with "…" shows in full on hover. */}
                    <div className={`text-sm font-medium ${column.wrap ? "wrap-break-word" : "truncate"}`} title={!column.wrap && typeof value === "string" ? value : undefined}>
                      {value}
                    </div>
                    {column.sub && <div className="mt-0.5 truncate text-xs text-neutral-500">{column.sub(row) ?? " "}</div>}
                  </td>
                  );
                })}
              </tr>
              {opened && (
                <tr>
                  <td colSpan={columns.length} className="px-4 pt-1 pb-4">
                    {opened}
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  const pages = <Pagination {...paging} />;
  if (!mobileCard) return <>{table}{pages}</>;
  return (
    <>
      {/* Phone / tablet: one white card with a compact row per record (like a contact list), not a card per row. */}
      <ul className={`animate-enter panel p-1.5 lg:hidden ${TABLE_BODY}`}>
        {paging.pageItems.map((row) => (
          <li key={rowKey(row)}>
            {/* A row that opens something is a button; one with its own buttons inside (e.g. Stock's Edit) is a plain box. */}
            {phoneDetails ? (
              <AccordionRow isOpen={openRow.openKey === rowKey(row)} onToggle={() => openRow.toggle(rowKey(row))} summary={mobileCard(row)} details={phoneDetails(row)} />
            ) : onRowClick && !cardHasButtons ? (
              <button type="button" onClick={() => onRowClick(row)} className={`press block w-full rounded-2xl px-3 py-3 text-left transition-colors hover-white ${activeKey === rowKey(row) ? "bg-white" : ""}`}>
                {mobileCard(row)}
              </button>
            ) : (
              <div className="px-3 py-3">{mobileCard(row)}</div>
            )}
            {expanded && activeKey === rowKey(row) && <div className="px-3 pb-3">{expanded(row)}</div>}
          </li>
        ))}
      </ul>
      {table}
      {pages}
    </>
  );
}

/**
 * The one search box of the app (usability review, 18 Dec): exactly the top bar's search: 44 px high, a 32 px black
 * round icon that turns on hover, the full width on a phone and 320 px from a tablet up.
 */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="group relative block w-full sm:w-80">
      {/* Above the input (z-10): the input's glass background is drawn later and would cover the black icon. */}
      <span className="pointer-events-none absolute top-1/2 left-1.5 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black text-white transition-transform duration-500 group-hover:rotate-90">
        <Search className="size-3.5" />
      </span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="glass h-11 w-full rounded-full pr-4 pl-12 text-sm shadow-sm outline-none transition-all hover-white focus:bg-white focus:shadow-md"
      />
    </label>
  );
}

export type Fact = [label: string, value: ReactNode];

/**
 * Label / value facts as a table (usability review, 18 Dec): DETAIL / VALUE headings, one row per fact, long values
 * wrapping. Empty values are skipped. Used by the catalogue drawer and the deal's quote.
 */
export function FactTable({ facts, labelWidth = "45%" }: { facts: Fact[]; labelWidth?: string }) {
  const rows = facts.filter(([, value]) => value !== undefined && value !== null && value !== false && value !== "");
  const columns: Column<Fact>[] = [
    { label: "Detail", cell: ([label]) => label, width: labelWidth },
    { label: "Value", cell: ([, value]) => value, wrap: true },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={([label]) => label} minWidth={360} emptyText="No details yet" pageSize={Infinity} />;
}
