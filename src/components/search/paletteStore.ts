/** Whether the search box is open: the header button and Ctrl+K / ⌘K open it, from anywhere. */
let isPaletteOpen = false;
const listeners = new Set<() => void>();

export function setPaletteOpen(open: boolean) {
  isPaletteOpen = open;
  listeners.forEach((notify) => notify());
}

export const openCommandPalette = () => setPaletteOpen(true);
export const togglePalette = () => setPaletteOpen(!isPaletteOpen);
export const paletteOpenNow = () => isPaletteOpen;

export function subscribePalette(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
