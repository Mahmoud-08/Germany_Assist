import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { googleSignIn } from '../api/client';
import { signedIn } from '../lib/auth';

// "Sign in with Google" (GM-41), with Google Identity Services: Google's own script draws the
// button and, after the user picks an account, hands us an ID token ("credential"). We send it to
// POST /auth/google; the API checks it with Google and either logs in, or (first time) gives a
// signup ticket so the user chooses a username next.
// Hidden when VITE_GOOGLE_CLIENT_ID is empty, so the app runs without a Google setup.
// The client ID is public by design (it is in every page that shows the button), so VITE_ is fine.
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

// The few parts of Google's script we use. Check them against Google's docs if something breaks:
// https://developers.google.com/identity/gsi/web/reference/js-reference
interface GoogleIdentity {
  initialize(options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: { theme?: string; size?: string; text?: string; width?: number },
  ): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

// The script is loaded and set up ONCE for the whole app (Google warns if initialize runs twice).
// Its callback calls whatever button is on screen now, through `onCredential`.
let onCredential: ((credential: string) => void) | null = null;
let ready: Promise<GoogleIdentity> | null = null;

function loadGoogle(clientId: string): Promise<GoogleIdentity> {
  ready ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    // `hl` sets the button's language. Without it Google follows the browser or Google account
    // language (Arabic on an Arabic Windows) while the page is English. Tested: the `locale`
    // option of renderButton does not do this, `hl` on the script does. When the app gets an
    // Arabic version (GM-54), pass the app's language here.
    script.src = 'https://accounts.google.com/gsi/client?hl=en';
    script.async = true;
    script.onload = () => {
      const id = window.google?.accounts.id;
      if (!id) return reject(new Error('Google sign-in did not load'));
      id.initialize({
        client_id: clientId,
        callback: (response) => onCredential?.(response.credential),
      });
      resolve(id);
    };
    script.onerror = () => {
      ready = null; // allow another try on the next visit to the page
      reject(new Error('Google sign-in could not be loaded'));
    };
    document.head.appendChild(script);
  });
  return ready;
}

// `next`: where to go after logging in (the page the user came from).
export function GoogleButton({ next }: { next: string }) {
  const navigate = useNavigate();
  const slot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let active = true;

    onCredential = (credential) => {
      setError(null);
      googleSignIn(credential)
        .then((result) => {
          if (result.needsUsername) {
            // The ticket goes in router state (memory), never in the URL or browser history text.
            navigate('/choose-username', {
              state: { signupTicket: result.signupTicket },
            });
          } else {
            signedIn(result);
            navigate(next, { replace: true });
          }
        })
        .catch((e: unknown) =>
          setError(e instanceof Error ? e.message : String(e)),
        );
    };

    loadGoogle(CLIENT_ID)
      .then((id) => {
        if (active && slot.current) {
          id.renderButton(slot.current, {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            width: 300,
          });
        }
      })
      .catch((e: Error) => active && setError(e.message));

    return () => {
      active = false;
      onCredential = null;
    };
  }, [navigate, next]);

  if (!CLIENT_ID) return null;
  return (
    <div className="flex flex-col gap-2">
      <div ref={slot} />
      {error && (
        <div role="alert" className="error">
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
