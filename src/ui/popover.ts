import { useEffect, useRef, useState } from 'react';

/** Look of the panels the pickers open below their field. */
export const POPOVER_PANEL = 'flex animate-pop-in flex-col gap-2.5 rounded-[18px] border border-line bg-surface p-3.5 shadow-pop';

/**
 * Open/close state for a panel that opens inline below its field (so scrolling sheets and
 * dialogs never clip it): scrolls it into view, closes on Escape or a press outside `root`.
 */
export function useInlinePopover<R extends HTMLElement = HTMLDivElement, P extends HTMLElement = HTMLDivElement>() {
  const [open, setOpen] = useState(false);
  const root = useRef<R>(null);
  const panel = useRef<P>(null);

  useEffect(() => {
    if (!open) return;
    panel.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close, true);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close, true);
    };
  }, [open]);

  return { open, setOpen, root, panel };
}
