import { useEffect, useState } from 'react';
import { accountApi } from './account-api';

let answer: Promise<boolean> | undefined;

/** Asked once per visit. A failed request may be asked again. */
function canUseGoogle(): Promise<boolean> {
  answer ??= accountApi.signInOptions().then(
    ({ google }) => google,
    () => {
      answer = undefined;
      return false;
    },
  );
  return answer;
}

/** Whether to offer Google. Null until the server has answered. */
export function useGoogleOffered(): boolean | null {
  const [offered, setOffered] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    void canUseGoogle().then((google) => {
      if (!cancelled) setOffered(google);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return offered;
}

/** What to say when Google sends someone back with an error in the address. */
export function googleProblem(code: string | null): string {
  if (!code) return '';
  if (code === 'access_denied') return 'Google sign-in was cancelled.';
  if (code === 'account_not_linked') {
    return 'This email already has an account. Sign in with your password instead.';
  }
  if (code === 'ACCOUNT_BLOCKED') {
    return 'This account is blocked. If you think this is a mistake, write to us at drawarium.app/feedback.';
  }
  return 'Google sign-in did not work. Please try again.';
}
