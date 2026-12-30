import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import type { User } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { homeFor } from '../../auth/RequireRole';
import { Field, useApiForm } from '../../ui/forms';
import { Failure } from '../../ui/states';

/** Only accepts paths on this site, so a crafted link cannot send people elsewhere after login. */
function useDestination() {
  const [params] = useSearchParams();
  const next = params.get('next');
  const safe = next?.startsWith('/') && !/^\/[/\\]/.test(next) ? next : undefined;
  return { query: safe ? `?next=${encodeURIComponent(safe)}` : '', after: (user: User) => safe ?? homeFor(user) };
}

export function LoginPage() {
  const { user, logIn } = useAuth();
  const navigate = useNavigate();
  const { query, after } = useDestination();
  const form = useApiForm({ defaultValues: { email: '', password: '' } }, async (values) => {
    navigate(after(await logIn(values)), { replace: true });
  });
  if (user) return <Navigate to={after(user)} replace />;
  return (
    <div className="page page-narrow">
      <title>Log in | Openings</title>
      <h1>Log in</h1>
      <form onSubmit={form.onSubmit} noValidate>
        {form.failure && <Failure error={form.failure} />}
        <Field label="Email" error={form.errorFor('email')}>
          {(p) => <input {...p} type="email" autoComplete="email" {...form.register('email', { required: 'Enter your email.' })} />}
        </Field>
        <Field label="Password" error={form.errorFor('password')}>
          {(p) => <input {...p} type="password" autoComplete="current-password" {...form.register('password', { required: 'Enter your password.' })} />}
        </Field>
        <button className="button" disabled={form.saving}>Log in</button>
      </form>
      <p>New here? <Link to={`/register${query}`}>Create an account</Link></p>
    </div>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const { query, after } = useDestination();
  const form = useApiForm({ defaultValues: { role: 'candidate', fullName: '', email: '', password: '' } }, async (values) => {
    navigate(after(await register(values)), { replace: true });
  });
  if (user) return <Navigate to={after(user)} replace />;
  return (
    <div className="page page-narrow">
      <title>Sign up | Openings</title>
      <h1>Create an account</h1>
      <form onSubmit={form.onSubmit} noValidate>
        {form.failure && <Failure error={form.failure} />}
        <fieldset className="choice">
          <legend>What brings you here?</legend>
          <label><input type="radio" value="candidate" {...form.register('role')} /> I am looking for a job</label>
          <label><input type="radio" value="recruiter" {...form.register('role')} /> I am hiring</label>
        </fieldset>
        <Field label="Full name" error={form.errorFor('fullName')}>
          {(p) => <input {...p} autoComplete="name" {...form.register('fullName', { required: 'Enter your name.' })} />}
        </Field>
        <Field label="Email" error={form.errorFor('email')}>
          {(p) => <input {...p} type="email" autoComplete="email" {...form.register('email', { required: 'Enter your email.' })} />}
        </Field>
        <Field label="Password" hint="At least 8 characters." error={form.errorFor('password')}>
          {(p) => <input {...p} type="password" autoComplete="new-password" {...form.register('password', { required: 'Choose a password.', minLength: { value: 8, message: 'Use at least 8 characters.' } })} />}
        </Field>
        <button className="button" disabled={form.saving}>Create account</button>
      </form>
      <p>Already have an account? <Link to={`/login${query}`}>Log in</Link></p>
    </div>
  );
}
