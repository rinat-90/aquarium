import { useEffect, useState } from 'react';
import { authClient } from '../../lib/auth-client';
import { googleProblem } from '../../lib/google-sign-in';
import { googleSignInInApp, inPhoneApp } from '../../lib/phone-app';
import { newAccountAddress } from '../../lib/visit-counts';
import { Button } from '../ui/Button';

type GoogleButtonProps = {
  /** The page to open after signing in. */
  returnTo: string;
  /** The page that explains what went wrong. It gets `error` in its address. */
  errorPath: string;
  /** Suggests this account when the person has several. */
  email?: string;
  onError: (message: string) => void;
};

/** Google's own colors: its rules don't allow others. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function GoogleButton({ returnTo, errorPath, email, onError }: GoogleButtonProps) {
  const [leaving, setLeaving] = useState(false);

  // Coming back with the browser's Back button can bring this page back as it was left.
  useEffect(() => {
    const reset = () => setLeaving(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  async function signIn() {
    setLeaving(true);
    onError('');
    if (inPhoneApp()) return signInWithApp();
    const returnUrl = `${window.location.origin}${returnTo}`;
    try {
      // On success the browser leaves for Google.
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: returnUrl,
        newUserCallbackURL: newAccountAddress(returnUrl),
        errorCallbackURL: `${window.location.origin}${errorPath}`,
        loginHint: email,
      });
      if (!error) return;
    } catch {
      // Told below.
    }
    onError('Could not open Google. Please try again.');
    setLeaving(false);
  }

  async function signInWithApp() {
    try {
      const problem = await googleSignInInApp(email);
      if (!problem) {
        // Opened anew, so that every part of the page knows who is signed in.
        window.location.assign(returnTo);
        return;
      }
      onError(googleProblem(problem));
    } catch {
      onError('Could not open Google. Please try again.');
    }
    setLeaving(false);
  }

  return (
    <Button variant="secondary" disabled={leaving} onClick={() => void signIn()}>
      <GoogleLogo />
      {leaving ? 'Opening Google…' : 'Continue with Google'}
    </Button>
  );
}
