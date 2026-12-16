import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';

// GM-69: live search. The box keeps its own text while typing; 300 ms after the last key the text
// goes to the URL, which runs the search (the API folds umlauts: "munchen" finds "München").
export function SearchBox({
  value,
  onSearch,
}: {
  value: string;
  onSearch: (text: string) => void;
}) {
  const [text, setText] = useState(value);

  // The URL can change from outside the box: a removed chip, "Clear all", the Back button. Then
  // the box shows the URL's text, unless the student is in the middle of typing something newer.
  // (React's pattern for "adjust state when a prop changes", without an extra effect.)
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value === '' || text.trim() === seen) setText(value);
  }

  useEffect(() => {
    const next = text.trim();
    if (next === value) return;
    const timer = setTimeout(() => onSearch(next), 300);
    // A new key before 300 ms cancels the old timer: only the last text is searched.
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return (
    <label className="relative flex min-w-0 flex-1 items-center">
      <span className="sr-only">Search programs or universities</span>
      <Search
        size={18}
        aria-hidden
        className="pointer-events-none absolute start-3 text-on-surface-variant"
      />
      <input
        type="search"
        className="w-full ps-10"
        value={text}
        placeholder="Program or university, e.g. munchen"
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
      />
    </label>
  );
}
