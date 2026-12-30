import { useEffect, useState } from 'react';
import { accountApi } from './account-api';

/** The ways to sign in without a password of ours. */
export type OtherSignIn = 'google' | 'apple';

let answer: Promise<OtherSignIn[]> | undefined;

/** Asked once per visit. A failed request may be asked again. */
function askWhatIsOffered(): Promise<OtherSignIn[]> {
  answer ??= accountApi.signInOptions().then(
    (options) => (['google', 'apple'] as const).filter((name) => options[name]),
    () => {
      answer = undefined;
      return [];
    },
  );
  return answer;
}

/** Which ones to offer. Null until the server has answered. */
export function useOtherSignIns(): OtherSignIn[] | null {
  const [offered, setOffered] = useState<OtherSignIn[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void askWhatIsOffered().then((names) => {
      if (!cancelled) setOffered(names);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return offered;
}

/** What to say when Google or Apple sends someone back with an error in the address. */
export function signInProblem(code: string | null): string {
  if (!code) return '';
  // Google's word and Apple's word for the same thing.
  if (code === 'access_denied' || code === 'user_cancelled_authorize') {
    return 'Sign-in was cancelled.';
  }
  if (code === 'account_not_linked') {
    return 'This email already has an account. Sign in with your password instead.';
  }
  if (code === 'ACCOUNT_BLOCKED') {
    return 'This account is blocked. If you think this is a mistake, write to us at drawarium.app/feedback.';
  }
  return 'Sign-in did not work. Please try again.';
}
