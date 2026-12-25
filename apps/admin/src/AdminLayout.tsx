import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Button } from '@aquarium/web/src/components/ui/Button';
import { authClient } from '@aquarium/web/src/lib/auth-client';
import { reportError } from '@aquarium/web/src/lib/report-error';
import { ADMIN_PAGES } from './admin-pages';
import { adminApi } from './lib/admin-api';
import { SignIn } from './SignIn';
import { AdminListSkeleton } from './Skeletons';
import '@aquarium/web/src/layout/AppLayout.css';
import '@aquarium/web/src/pages/AlbumPage/AlbumPage.css';
import './admin.css';

/**
 * Asks who is there before it shows a page. This is only what is shown: the server
 * checks every request itself.
 */
export function AdminLayout() {
  const { data, isPending, error, refetch } = authClient.useSession();

  if (data) return <Frame key={data.user.id} email={data.user.email} />;
  if (isPending) return null;
  if (error) return <Failed onRetry={() => void refetch()} />;
  return <SignIn />;
}

function Frame({ email }: { email: string }) {
  const { pathname } = useLocation();
  const [state, setState] = useState<'checking' | 'allowed' | 'refused' | 'failed'>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    adminApi.access().then(
      ({ allowed }) => {
        if (!cancelled) setState(allowed ? 'allowed' : 'refused');
      },
      (error: unknown) => {
        reportError(error);
        if (!cancelled) setState('failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === 'failed') {
    return (
      <Failed
        onRetry={() => {
          setState('checking');
          setAttempt(attempt + 1);
        }}
      />
    );
  }
  if (state === 'refused') {
    return (
      <main className="admin-gate">
        <h1>No access</h1>
        <p>{email} is not the account that looks after Drawarium.</p>
        <SignOut />
      </main>
    );
  }

  return (
    <div className="app-layout">
      <header className="app-bar admin-bar">
        <Link className="app-bar__brand" to="/families">
          <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
          Admin
        </Link>
        <SignOut />
      </header>
      {/* This element scrolls, so a new one per page starts each page at the top. */}
      <main key={pathname} className="app-content">
        <div className="admin">
          <nav className="admin-nav" aria-label="Admin">
            {ADMIN_PAGES.map((page) => (
              <NavLink key={page.to} to={page.to}>
                {page.label}
              </NavLink>
            ))}
          </nav>
          {state === 'checking' ? <AdminListSkeleton /> : <Outlet />}
        </div>
      </main>
    </div>
  );
}

function SignOut() {
  const [failed, setFailed] = useState(false);
  return (
    <Button
      variant="ghost"
      onClick={() => {
        setFailed(false);
        authClient.signOut().then(
          (result) => setFailed(Boolean(result.error)),
          () => setFailed(true),
        );
      }}
    >
      {failed ? 'Could not sign out. Try again' : 'Sign out'}
    </Button>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="admin-gate" role="alert">
      <h1>The admin didn&apos;t load</h1>
      <p>Check your connection and try again.</p>
      <Button onClick={onRetry}>Try again</Button>
    </main>
  );
}
