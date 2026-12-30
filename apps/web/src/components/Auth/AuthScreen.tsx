import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { authClient } from '../../lib/auth-client';
import { firstFishName, readFirstFish } from '../../lib/first-fish';
import { signInProblem, useOtherSignIns } from '../../lib/other-sign-ins';
import {
  loginPath,
  safeRedirect,
  signupPath,
  verifyEmailPath,
  withoutLinkError,
} from '../../lib/safe-redirect';
import { wasSignedIn } from '../../lib/signed-in-hint';
import { confirmedAddress } from '../../lib/waiting-fish';
import { SignInButtons } from '../SignInButtons/SignInButtons';
import { countStep } from '../../lib/visit-counts';
import { AuthFormSkeleton } from '../skeletons/PageSkeletons';

export function AuthScreen() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { path: redirectTo, brokenLink } = withoutLinkError(safeRedirect(params.get('redirect')));

  const { data: session, isPending } = authClient.useSession();

  const isSignUp = location.pathname === '/signup';

  const otherSignIns = useOtherSignIns();

  const [expectSession] = useState(wasSignedIn);
  const [firstFish] = useState(readFirstFish);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(
    () =>
      signInProblem(params.get('error')) ||
      (brokenLink ? 'That link no longer works. Sign in, and we can send you a new one.' : ''),
  );
  const [loading, setLoading] = useState(false);

  // Only someone who was signed in here has a reason to wait for the answer.
  if (isPending && expectSession) {
    return <AuthFormSkeleton pathname={location.pathname} />;
  }

  if (session) {
    return (
      <Navigate
        to={
          session.user.emailVerified ? redirectTo : verifyEmailPath(session.user.email, redirectTo)
        }
        replace
      />
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = isSignUp
        ? await authClient.signUp.email({
            name,
            email,
            password,
            // The link in the email opens the page they came for.
            callbackURL: await confirmedAddress(redirectTo),
          })
        : await authClient.signIn.email({
            email,
            password,
          });

      if (result.error?.code === 'EMAIL_NOT_VERIFIED') {
        // That page can send the link again.
        navigate(verifyEmailPath(email.trim(), redirectTo));
        return;
      }

      if (result.error) {
        setError(result.error.message ?? 'Authentication failed');
        return;
      }

      if (isSignUp) {
        countStep('account');
        navigate(verifyEmailPath(email.trim(), redirectTo), { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch {
      setError('Unable to connect to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h1>{isSignUp ? 'Create an account' : 'Sign in'}</h1>
      <p className="auth-lead">
        {firstFish
          ? `${firstFishName(firstFish)} will be waiting for you inside.`
          : 'Draw a fish and watch it swim in your own aquarium.'}
      </p>

      {params.has('deleted') && !isSignUp && (
        <div className="auth-success" role="status">
          Your account and everything in it have been deleted.
        </div>
      )}

      {otherSignIns?.length !== 0 && (
        <div className={`auth-others ${otherSignIns ? '' : 'auth-others--waiting'}`}>
          {/* Its place is kept while the server is asked, so the form does not jump. */}
          {otherSignIns && (
            <SignInButtons
              names={otherSignIns}
              returnTo={redirectTo}
              errorPath={isSignUp ? signupPath(redirectTo) : loginPath(redirectTo)}
              onError={setError}
            />
          )}
          <p className="auth-or">or</p>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {isSignUp && (
          <div className="auth-field">
            <label htmlFor="auth-name">Your name</label>
            <input
              className="ui-input"
              id="auth-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              required
            />
          </div>
        )}

        <div className="auth-field">
          <label htmlFor="auth-email">Email address</label>
          <input
            className="ui-input"
            id="auth-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </div>

        <div className="auth-field">
          <label htmlFor="auth-password">Password</label>

          <div className="auth-password-wrapper">
            <input
              className="ui-input"
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              minLength={8}
              required
            />

            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {!isSignUp && (
          <p className="auth-forgot">
            <Link to="/forgot-password">Forgot password?</Link>
          </p>
        )}

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <button className="ui-button ui-button--primary" type="submit" disabled={loading}>
          {loading ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
        </button>
      </form>

      <p className="auth-switch">
        {isSignUp ? 'Already have an account?' : 'New here?'}{' '}
        <Link
          to={isSignUp ? loginPath(redirectTo) : signupPath(redirectTo)}
          onClick={() => setError('')}
        >
          {isSignUp ? 'Sign in' : 'Create an account'}
        </Link>
      </p>

      <p className="auth-terms">
        By continuing, you agree to the <Link to="/terms">Terms</Link> and{' '}
        <Link to="/privacy">Privacy</Link>.
      </p>
    </>
  );
}
