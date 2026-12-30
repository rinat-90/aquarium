import { useState, type FormEvent } from 'react';
import { Button } from '@aquarium/web/src/components/ui/Button';
import { authClient } from '@aquarium/web/src/lib/auth-client';

const FORGOT_PASSWORD = 'https://drawarium.app/forgot-password';

/** With a password only: Google and Apple bring people back to the families' site. */
export function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      // The session is there now, and the layout shows the pages.
      if (result.error) setError(result.error.message ?? 'That did not work. Please try again.');
    } catch {
      setError('The server is not answering. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-gate">
      <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
      <h1>Admin</h1>
      <p>Sign in with the email and password of your Drawarium account.</p>
      <form onSubmit={(event) => void signIn(event)}>
        <div>
          <label className="ui-label" htmlFor="email">
            Email address
          </label>
          <input
            id="email"
            className="ui-input"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div>
          <label className="ui-label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className="ui-input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p>
        Do you use Google or Apple, or forgot your password?{' '}
        <a href={FORGOT_PASSWORD}>Get a password by email</a>
      </p>
    </main>
  );
}
