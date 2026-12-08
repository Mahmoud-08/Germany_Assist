import type { ReactNode } from 'react';

// The top of every page in the Stitch design: a small mono "eyebrow" line, the page title, and
// optionally something on the right (a count, a button). `children` sits under the title.
export function PageHeader({
  eyebrow,
  title,
  aside,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div className="flex max-w-prose flex-col gap-1">
        <span className="eyebrow">{eyebrow}</span>
        <h1 className="text-headline-md md:text-headline-lg">{title}</h1>
        {children}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </header>
  );
}
