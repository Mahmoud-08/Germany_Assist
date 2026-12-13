import { useState } from 'react';

// Shows a recovery code (GM-57) big and monospaced, with a Copy button. Used right after sign-up,
// after a password reset, and on the account page. The code is never stored in the browser: it
// lives in this component's props for as long as the page is open.
export function RecoveryCodeBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false); // no clipboard access: the code is on screen, select and copy by hand
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p
        data-testid="recovery-code"
        className="select-all rounded-md border border-outline-variant px-4 py-3 text-center font-mono text-title-lg tracking-widest"
      >
        {code}
      </p>
      <div className="form-actions">
        <button type="button" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
    </div>
  );
}
