import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { preloadMainPages } from '../app/page-loaders';
import { Icon, type IconName } from '../components/ui/Icon';
import { Skeleton } from '../components/ui/Skeleton';
import { authClient } from '../lib/auth-client.ts';
import { msg, t } from '../i18n';
import '../components/ui/ui.css';
import './AppLayout.css';

// The header shows these on wide screens and the bottom bar on narrow ones.
const navItems: { to: string; icon: IconName; label: string }[] = [
  { to: '/aquariums', icon: 'aquarium', label: msg('Aquariums') },
  { to: '/album', icon: 'album', label: msg('Album') },
  { to: '/fish/create', icon: 'fish', label: msg('Add fish') },
  { to: '/tv/manage', icon: 'tv', label: msg('TV') },
  { to: '/profile', icon: 'user', label: msg('Profile') },
];

type SessionUser = {
  name: string;
};

/** The children stand in for the page while it is not known yet whether it may be shown. */
export function AppLayout({ children }: { children?: ReactNode }) {
  const { data } = authClient.useSession();

  const session = data as { user: SessionUser } | null;

  const displayName = session?.user?.name?.trim() || t('Aquarium User');

  const { pathname } = useLocation();

  useEffect(() => preloadMainPages(), []);

  return (
    <div className="app-layout">
      <header className="app-bar">
        <Link className="app-bar__brand" to="/aquariums" aria-label={t('Drawarium home')}>
          <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
        </Link>
        <nav className="app-bar__nav" aria-label={t('Main navigation')}>
          {navItems
            .filter((item) => item.to !== '/profile')
            .map((item) => (
              <NavLink key={item.to} to={item.to} className="app-bar__link">
                <Icon name={item.icon} />
                {t(item.label)}
              </NavLink>
            ))}
        </nav>
        <Link
          className="app-bar__avatar"
          to="/profile"
          aria-label={t('Profile: {name}', { name: displayName })}
        >
          {session ? (
            displayName.charAt(0).toUpperCase()
          ) : (
            <Skeleton shape="round" width="100%" height="100%" />
          )}
        </Link>
      </header>
      {/* This element scrolls, so a new one per page starts each page at the top. */}
      <main key={pathname} className="app-content">
        {children ?? <Outlet />}
      </main>
      <nav className="app-tabs" aria-label={t('Main navigation')}>
        {navItems.map((item) => (
          <NavLink key={item.to} to={item.to} className="app-tabs__item">
            <Icon name={item.icon} size={24} />
            {t(item.label)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
