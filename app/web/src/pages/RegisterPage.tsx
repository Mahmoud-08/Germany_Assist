import { AuthForm } from '../components/AuthForm';
import { PageHeader } from '../components/ui/PageHeader';

export function RegisterPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader eyebrow="Account" title="Create an account">
        <p className="card-meta">
          A username and a password, nothing else. We don't ask for your email, so keep your password
          safe: it can't be reset.
        </p>
      </PageHeader>
      <AuthForm mode="register" />
    </main>
  );
}
