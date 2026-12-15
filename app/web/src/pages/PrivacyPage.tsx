import { Link } from 'react-router';
import { PageHeader } from '../components/ui/PageHeader';

// What we store and what we don't (GM-57). Plain facts that match the code: if the database or
// the web app starts keeping something new, this page changes in the same commit.
export function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-prose flex-col gap-6">
      <PageHeader eyebrow="Privacy" title="What we store about you">
        <p className="card-meta">
          Short version: a username, your answers, and the programs you saved. No email, no real
          name, no tracking.
        </p>
      </PageHeader>

      <section className="section">
        <h2>What we store</h2>
        <ul className="note">
          <li>
            <strong>Your username</strong>, the name you chose.
          </li>
          <li>
            <strong>Your password</strong>, only as a scrambled one-way hash (argon2id). We can’t
            read it, not even you can get it back.
          </li>
          <li>
            <strong>Your recovery code</strong>, also only as a hash.
          </li>
          <li>
            <strong>If you use Google sign-in:</strong> only Google’s internal account number for
            you. Not your email, name or photo.
          </li>
          <li>
            <strong>Your profile answers</strong> (degree, university, grades, language
            certificates, preferences) and <strong>the programs you saved</strong> to your
            checklist, and <strong>which checklist steps you ticked as done</strong>. They are tied to your account, so each account sees only its own.
          </li>
          <li>
            <strong>Your logins:</strong> for each device that is logged in, a hash of its login
            token and when it expires.
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>What we don’t do</h2>
        <ul className="note">
          <li>We don’t ask for or store your email address or real name.</li>
          <li>There are no analytics, advertising or tracking scripts on this site.</li>
          <li>We don’t sell or share your data.</li>
        </ul>
      </section>

      <section className="section">
        <h2>Cookies and your browser</h2>
        <ul className="note">
          <li>
            One cookie, <code>ga_refresh</code>, keeps you logged in for up to 30 days. Scripts on
            the page can’t read it, and it is sent only to our login routes. Logging out deletes it.
          </li>
          <li>Your light or dark theme choice is saved in your browser (not on our server).</li>
          <li>
            The login and sign-up pages load Google’s sign-in button from Google. That is Google’s
            code under Google’s own terms; it happens only on those pages.
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>Your control</h2>
        <ul className="note">
          <li>
            <strong>Delete everything:</strong> <Link to="/account">Account</Link> → “Delete
            account” removes your account, profile, checklist, ticked steps and logins right away.
          </li>
          <li>
            <strong>Forgot your password?</strong> There is no email, so the recovery code you got
            at sign-up is the only way back. Keep it safe.
          </li>
          <li>
            The data on programs is public information from universities and DAAD, with its source
            and the date we last checked it. Only the university decides who is admitted.
          </li>
        </ul>
      </section>
    </main>
  );
}
