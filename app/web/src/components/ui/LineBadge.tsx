import type { ReactNode } from 'react';

// The U-Bahn line chip ("U2 · SEARCH") from the Stitch design. Decoration only: it names a part of
// the app, never a fact about a program.
const COLOR = {
  gold: 'bg-ubahn-gold text-on-gold',
  red: 'bg-ubahn-red text-on-gold',
  blue: 'bg-ubahn-blue text-white',
  green: 'bg-ubahn-green text-white',
  cyan: 'bg-energy-cyan text-on-gold',
} as const;

export function LineBadge({
  color,
  children,
}: {
  color: keyof typeof COLOR;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-sm px-2 py-0.5 font-mono text-mono-sm ${COLOR[color]}`}
    >
      {children}
    </span>
  );
}
