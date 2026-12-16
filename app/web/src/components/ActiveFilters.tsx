import { X } from 'lucide-react';
import type { Chip } from '../lib/programFilters';

interface Props {
  chips: Chip[];
  onRemove: (chip: Chip) => void;
  onClearAll: () => void;
}

// One removable chip per active filter, so the student sees what is applied and can drop a
// single one without hunting for it in the controls. "Clear all" sits right after them.
export function ActiveFilters({ chips, onRemove, onClearAll }: Props) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul className="chips" aria-label="Active filters">
        {chips.map((chip) => (
          <li key={chip.key}>
            <button type="button" onClick={() => onRemove(chip)}>
              {chip.label} <X size={14} aria-hidden />
              <span className="sr-only"> (remove filter)</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="text-button" onClick={onClearAll}>
        Clear all
      </button>
    </div>
  );
}
