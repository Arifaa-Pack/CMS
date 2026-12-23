import type { SearchResult } from "@/components/search/useGlobalSearch";

/**
 * Global search (team, 24 Dec, as in the CRM): the CMS's action buttons and where each is. A button inside one item
 * opens the Overview, where any content type and item can be picked. Buttons on every form (Save, Cancel, Close) are
 * left out: they would match everywhere.
 */
type Button = [title: string, words: string];

const AN_ITEM = "Content → an item";

const GROUPS: { where: string; href: string; restoreOnly?: boolean; buttons: Button[] }[] = [
  {
    where: AN_ITEM,
    href: "/",
    buttons: [
      ["Publish", "live website go"],
      ["Schedule publish", "later date time plan"],
      ["Preview", "see check website"],
      ["Discard Draft", "throw away undo changes"],
      ["Take Off The Website", "unpublish hide remove live"],
      ["Duplicate", "copy clone"],
      ["Delete", "remove"],
      ["Versions", "history old earlier"],
      ["Restore Into Draft", "version back old"],
      ["Upload New", "media image file picture"],
      ["Add", "new item section list"],
      ["Move up / Move down", "order reorder sort"],
    ],
  },
  {
    where: "Content → a list",
    href: "/",
    buttons: [
      ["New", "add create item"],
      ["Publish selected", "bulk many publish"],
      ["Take Off selected", "bulk many unpublish"],
      ["Delete selected", "bulk many remove"],
      ["Filters", "status sort filter"],
    ],
  },
  { where: "Media Library", href: "/media", buttons: [["Upload", "add file image video new"], ["Alt Text", "description image text"], ["Delete", "remove file"], ["Restore", "undelete bring back file"]] },
  { where: "Deleted Items", href: "/deleted", restoreOnly: true, buttons: [["Restore", "undelete bring back"], ["Details", "see view"]] },
  { where: "Menu", href: "/", buttons: [["Log Out", "sign out logout exit"]] },
];

/** Every button the person can use, as search results ("Button" on the right). */
export const buttonResults = (canRestore: boolean): SearchResult[] =>
  GROUPS.filter((group) => !group.restoreOnly || canRestore).flatMap((group) =>
    group.buttons.map(([title, words]) => ({ key: `button:${group.where}:${title}`, title, subtitle: group.where, trailing: "Button", href: group.href, words })),
  );
