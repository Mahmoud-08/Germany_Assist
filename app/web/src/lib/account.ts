import { getAuth, subscribeAuth } from './auth';
import { loadProfile, resetProfile } from './profile';
import { loadProgress, resetProgress } from './progress';
import { loadShortlist, resetShortlist } from './shortlist';

// Ties the account's data to who is logged in (GM-42, GM-43). When a user logs in, their profile,
// checklist and ticked steps are loaded; when they log out, all three are emptied. Pages never
// have to remember to do either, and a new account can never be shown the previous account's data.

// Before accounts owned their data, the browser kept ONE profile and ONE checklist under these
// keys, shared by everybody who used it. They are never read again (they are not anybody's data
// now), so they are deleted.
const LEGACY_KEYS = ['ga.profile', 'ga.shortlist'];

export function removeLegacyData() {
  try {
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // storage blocked: nothing there to remove
  }
}

// Which user the stores currently hold data for (null = nobody).
let loadedFor: string | null = null;

function sync() {
  const auth = getAuth();
  const userId = auth.status === 'in' ? auth.user.id : null;
  // 'loading' (the start-up check) is neither in nor out yet: wait. Also the token being renewed
  // calls this again for the same user: nothing to do.
  if (auth.status === 'loading' || userId === loadedFor) return;

  loadedFor = userId;
  // Always empty first, so for a moment after switching accounts nothing of the old one shows.
  resetProfile();
  resetShortlist();
  resetProgress();
  if (userId) {
    loadProfile();
    loadShortlist();
    loadProgress();
  }
}

// Called once when the app starts (main.tsx).
export function startAccountSync() {
  removeLegacyData();
  subscribeAuth(sync);
  sync();
}
