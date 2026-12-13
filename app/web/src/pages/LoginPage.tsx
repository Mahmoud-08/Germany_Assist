import { AuthForm } from '../components/AuthForm';
import { PageHeader } from '../components/ui/PageHeader';

export function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader eyebrow="Account" title="Log in" />
      <AuthForm mode="login" />
    </main>
  );
}
