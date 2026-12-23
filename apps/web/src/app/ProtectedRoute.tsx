import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { authClient } from '../lib/auth-client';
import { loginPath } from '../lib/safe-redirect';
import { rememberSignedIn } from '../lib/signed-in-hint';

export function ProtectedRoute() {
  const { pathname, search } = useLocation();
  const { data: session, isPending, error } = authClient.useSession();

  const signedIn = Boolean(session);
  useEffect(() => {
    if (!isPending && !error) rememberSignedIn(signedIn);
  }, [isPending, error, signedIn]);

  if (isPending) {
    return <div>Loading aquarium...</div>;
  }

  if (error) {
    return <div>Unable to check your session. Please try again.</div>;
  }

  if (!session) {
    return <Navigate to={loginPath(pathname + search)} replace />;
  }

  if (!session.user.emailVerified) {
    return (
      <Navigate to={`/verify-email?email=${encodeURIComponent(session.user.email)}`} replace />
    );
  }

  return <Outlet />;
}
