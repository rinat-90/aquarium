import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { AdminSkeleton } from '../../components/skeletons/PageSkeletons';
import { Button } from '../../components/ui/Button';
import { adminApi } from '../../lib/admin-api';
import { reportError } from '../../lib/report-error';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import { ADMIN_PAGES } from './admin-pages';
import './AdminPage.css';

// Going from one admin page to another opens this layout anew. It is asked again
// each time, but the page need not wait for the same answer.
let wasAllowed = false;

/**
 * The frame around the pages for the owner of the site. Anyone else gets "page not
 * found". This is only what is shown: the server checks every request itself.
 */
export function AdminLayout() {
  const { pathname } = useLocation();
  const [state, setState] = useState<'checking' | 'allowed' | 'refused' | 'failed'>(
    wasAllowed ? 'allowed' : 'checking',
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    adminApi.access().then(
      ({ allowed }) => {
        wasAllowed = allowed;
        if (!cancelled) setState(allowed ? 'allowed' : 'refused');
      },
      (error: unknown) => {
        reportError(error);
        // A page that is open already says itself what did not load.
        if (!cancelled) setState((now) => (now === 'allowed' ? now : 'failed'));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === 'refused') return <ErrorPage notFound />;
  if (state === 'checking') return <AdminSkeleton path={pathname.replace(/\/+$/, '')} />;
  if (state === 'failed') {
    return (
      <div className="admin" role="alert">
        <p>This page didn&apos;t load. Check your connection and try again.</p>
        <Button
          onClick={() => {
            setState('checking');
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="admin">
      <nav className="admin-nav" aria-label="Admin">
        {ADMIN_PAGES.map((page) => (
          <NavLink key={page.to} to={page.to}>
            {page.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
