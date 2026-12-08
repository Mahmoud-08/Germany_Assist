import { useEffect, useState } from 'react';

// Dark or light (GM-64). Dark is the default, as in the Stitch design. The choice lives in
// localStorage; the two pure functions are tested, the hook is the only code that touches the page.
// index.html runs the same rule before React starts, so the first paint already has the right theme.
export type Theme = 'dark' | 'light';
export const THEME_KEY = 'ga.theme';

// localStorage is user-editable text: only the exact word "light" picks light, anything else is dark.
export function parseTheme(raw: string | null): Theme {
  return raw === 'light' ? 'light' : 'dark';
}

export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null; // storage blocked (private mode): fall back to the default
  }
}

export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(() => parseTheme(readStorage()));

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // not saved: the theme still applies for this visit
    }
  }, [theme]);

  return { theme, toggle: () => setTheme(otherTheme) };
}
