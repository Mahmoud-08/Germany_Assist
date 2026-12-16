import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

// GM-69: the filters on a phone, as a sheet from the bottom. Built on the browser's own <dialog>
// (no library): showModal() keeps the keyboard focus inside, Esc closes it, and the page behind
// cannot be clicked. Filters apply at once (the list behind updates); the button at the bottom
// only closes the sheet and says how many programs are shown.
export function FilterSheet({
  open,
  onClose,
  onClearAll,
  total,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onClearAll: () => void;
  total: number | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="filter-sheet-title"
      // Esc, or the close() above: tell the page, so its state stays in step.
      onClose={onClose}
      // A click on the dark backdrop lands on the <dialog> itself, not on its content.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85svh] flex-col">
        <header className="flex items-center justify-between border-b border-outline-variant px-5 py-3">
          <h2 id="filter-sheet-title" className="text-headline-sm">
            Filters
          </h2>
          <button
            type="button"
            className="size-9 px-0"
            onClick={onClose}
            aria-label="Close filters"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        <footer className="flex items-center justify-between gap-3 border-t border-outline-variant px-5 py-3">
          <button type="button" className="text-button" onClick={onClearAll}>
            Clear all
          </button>
          <button
            type="button"
            className="border-ubahn-gold bg-ubahn-gold text-on-gold"
            onClick={onClose}
          >
            {total === null ? 'Show programs' : `Show ${total} programs`}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
