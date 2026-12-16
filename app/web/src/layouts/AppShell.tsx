import { Moon, Sun } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { logOut, useAuth } from '../lib/auth';
import { useShortlist } from '../lib/shortlist';
import { useTheme } from '../lib/theme';

// The frame around every page (GM-64, Stitch's shared header): logo, main navigation, theme
// switch, then the page itself (<Outlet />), then the footer. Routes are nested under it in App.tsx.
// NavLink sets aria-current="page" on the link of the open page; the gold underline reads that.
const NAV = [
  { to: '/programs', label: 'Programs' },
  { to: '/matches', label: 'Matches' },
  { to: '/checklist', label: 'Checklist' },
  { to: '/timeline', label: 'Timeline' },
  { to: '/profile', label: 'Profile' },
];

const navLink =
  'whitespace-nowrap border-b-2 border-transparent pb-1 font-body text-label-lg text-on-surface-variant no-underline transition-colors hover:text-on-surface hover:no-underline aria-[current=page]:border-ubahn-gold aria-[current=page]:text-primary';

export function AppShell() {
  const { theme, toggle } = useTheme();
  const { ids } = useShortlist();

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
          <Logo />
          <nav
            aria-label="Main"
            className="order-last flex w-full flex-wrap gap-x-5 gap-y-2 md:order-none md:w-auto md:gap-x-6"
          >
            {NAV.map(({ to, label }) => (
              <NavLink key={to} to={to} className={navLink}>
                {label}
                {/* The shortlist count, as the old ChecklistLink showed it. */}
                {to === '/checklist' && ids.length > 0 && (
                  <span className="ms-1 font-mono text-mono-sm">({ids.length})</span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <Account />
            <button
              type="button"
              onClick={toggle}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="size-9 px-0"
            >
              {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 py-8">
        <Outlet />
      </div>

      <footer className="border-t border-outline-variant py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 sm:flex-row sm:items-center sm:justify-between">
          <span className="eyebrow">Germany_Assist · Cairo → Germany</span>
          <span className="card-meta">
            Every fact links to its source. Only the university decides who is admitted.{' '}
            <Link to="/privacy">Privacy</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}

// The account corner of the header (GM-41). Nothing while the start-up check runs, so a logged-in
// user never sees "Log in" flash for a moment. "Log in" remembers this page, to come back after.
function Account() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return null;
  if (auth.status === 'out') {
    const onAuthPage = ['/login', '/register', '/choose-username', '/forgot-password'].includes(location.pathname);
    return (
      <Link
        to="/login"
        state={onAuthPage ? undefined : { from: location.pathname + location.search }}
        className="font-body text-label-lg"
      >
        Log in
      </Link>
    );
  }
  return (
    <>
      <Link to="/account" className="font-mono text-mono-sm" title="Account settings">
        {auth.user.username}
      </Link>
      {/* logOut never leaves you logged in here, even if the API can't be reached. */}
      <button type="button" onClick={() => void logOut().catch(() => {})}>
        Log out
      </button>
    </>
  );
}

// Stitch's logo: three bars in the colors of the German flag, then the name.
export function Logo() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2 rounded-sm text-on-surface no-underline hover:no-underline"
    >
      <span className="flex w-5 flex-col gap-0.5" aria-hidden>
        <span className="h-1 rounded-full bg-on-surface" />
        <span className="h-1 rounded-full bg-ubahn-red" />
        <span className="h-1 rounded-full bg-ubahn-gold" />
      </span>
      <span className="font-headline text-title-lg tracking-tight">Germany_Assist</span>
    </Link>
  );
}
