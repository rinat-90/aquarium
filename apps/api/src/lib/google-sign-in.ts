import { removeUnconfirmedSignUp } from './unconfirmed-sign-up.js';

/** The part of a Google profile that is used. Better Auth has checked where it came from. */
type GoogleProfile = { email: string; email_verified: boolean };

/** Google sign-in, or undefined while its keys are not set. */
export function googleProvider(env: NodeJS.ProcessEnv = process.env) {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  if (!clientId || !clientSecret) return undefined;

  return {
    clientId,
    clientSecret,
    // A family often shares one browser, so always ask which account to use.
    prompt: 'select_account' as const,
    mapProfileToUser: async (profile: GoogleProfile) => {
      if (profile.email_verified) await removeUnconfirmedSignUp(profile.email);
      // Nothing shows the Google photo, so it is not kept.
      return { image: undefined };
    },
  };
}
