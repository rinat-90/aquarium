import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { authClient } from '../lib/auth-client';
import { loginPath, verifyEmailPath } from '../lib/safe-redirect';
import { rememberSignedIn } from '../lib/signed-in-hint';
import { ConnectionLostPage } from '../pages/ErrorPage/ConnectionLostPage';
import { SessionSkeleton } from './RouteSkeleton';

export function ProtectedRoute() {
  const { pathname, search } = useLocation();
  const { data: session, isPending, error, refetch } = authClient.useSession();

  const signedIn = Boolean(session);
  useEffect(() => {
    if (!isPending && !error) rememberSignedIn(signedIn);
  }, [isPending, error, signedIn]);

  if (isPending) {
    return <SessionSkeleton />;
  }

  // The check runs again each time someone comes back to the app. When it fails then,
  // the page stays, along with whatever is being drawn on it.
  if (error && !session) {
    return <ConnectionLostPage onRetry={() => void refetch()} />;
  }

  if (!session) {
    return <Navigate to={loginPath(pathname + search)} replace />;
  }

  if (!session.user.emailVerified) {
    return <Navigate to={verifyEmailPath(session.user.email, pathname + search)} replace />;
  }

  return <Outlet />;
}
