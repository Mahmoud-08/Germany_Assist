import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';

// Wraps the pages that show an account's own data (profile, matches, checklist) (GM-42).
// - still checking whether you are logged in (page just opened): show nothing, so a logged-in
//   user never sees the login page flash by;
// - not logged in: go to /login, and remember this page so login brings you back to it;
// - logged in: show the page (<Outlet />).
export function RequireAuth() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return null;
  if (auth.status === 'out') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }
  return <Outlet />;
}
