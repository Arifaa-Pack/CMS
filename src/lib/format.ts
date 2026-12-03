/** "2 Dec, 5:12 PM": when an item was saved, published or changed (empty when there is no date). */
export const formatWhen = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-AE", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
