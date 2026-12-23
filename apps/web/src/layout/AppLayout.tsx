import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { preloadMainPages } from '../app/page-loaders';
import { authClient } from '../lib/auth-client.ts';
import './AppLayout.css';

type NavIconName = 'waves' | 'fish' | 'radio-tower' | 'user-round';

function NavIcon({ name }: { name: NavIconName }) {
  const paths: Record<NavIconName, ReactNode> = {
    waves: (
      <>
        <path d="M2 6c.6 0 1.1.3 1.5.7a4.2 4.2 0 0 0 6 0 2 2 0 0 1 3 0 4.2 4.2 0 0 0 6 0c.4-.4.9-.7 1.5-.7" />
        <path d="M2 12c.6 0 1.1.3 1.5.7a4.2 4.2 0 0 0 6 0 2 2 0 0 1 3 0 4.2 4.2 0 0 0 6 0c.4-.4.9-.7 1.5-.7" />
        <path d="M2 18c.6 0 1.1.3 1.5.7a4.2 4.2 0 0 0 6 0 2 2 0 0 1 3 0 4.2 4.2 0 0 0 6 0c.4-.4.9-.7 1.5-.7" />
      </>
    ),
    fish: (
      <>
        <path d="M6.5 12c2.4-4 5.8-6 9.5-6 2.5 0 4.5 2.7 5 6-.5 3.3-2.5 6-5 6-3.7 0-7.1-2-9.5-6Z" />
        <path d="M6.5 12 2 7v10l4.5-5Z" />
        <path d="M13 9.5h.01" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
    'radio-tower': (
      <>
        <path d="M4.9 19.1a10 10 0 0 1 0-14.2" />
        <path d="M7.8 16.2a6 6 0 0 1 0-8.4" />
        <path d="M19.1 4.9a10 10 0 0 1 0 14.2" />
        <path d="M16.2 7.8a6 6 0 0 1 0 8.4" />
        <circle cx="12" cy="12" r="2" />
        <path d="m12 14 0 8" />
        <path d="m9 22 3-8 3 8" />
      </>
    ),
    'user-round': (
      <>
        <circle cx="12" cy="8" r="5" />
        <path d="M20 21a8 8 0 0 0-16 0" />
      </>
    ),
  };

  return (
    <svg
      className="aquariums-mobile-nav__svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

// The header shows these on wide screens and the bottom bar on narrow ones.
const navItems: { to: string; icon: NavIconName; label: string }[] = [
  { to: '/aquariums', icon: 'waves', label: 'Aquariums' },
  { to: '/fish/create', icon: 'fish', label: 'Create Fish' },
  { to: '/tv/manage', icon: 'radio-tower', label: 'TV' },
  { to: '/profile', icon: 'user-round', label: 'Profile' },
];

type SessionUser = {
  name: string;
};

export function AppLayout() {
  const { data } = authClient.useSession();

  const session = data as { user: SessionUser } | null;

  const displayName = session?.user?.name?.trim() || 'Aquarium User';

  const { pathname } = useLocation();

  useEffect(() => preloadMainPages(), []);

  return (
    <div className="aquariums-layout">
      <header className="aquariums-topbar">
        <Link className="aquariums-topbar__brand" to="/aquariums" aria-label="Drawarium home">
          <img
            className="aquariums-topbar__brand-logo"
            src="/drawarium-header.webp"
            alt="Drawarium"
          />
        </Link>
        <nav className="aquariums-topbar__nav" aria-label="Main navigation">
          {navItems
            .filter((item) => item.to !== '/profile')
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `aquariums-topbar__nav-item${isActive ? ' is-active' : ''}`
                }
              >
                <NavIcon name={item.icon} />
                {item.label}
              </NavLink>
            ))}
        </nav>
        <Link className="aquariums-account" to="/profile" aria-label={`Profile: ${displayName}`}>
          <span className="aquariums-account__avatar" aria-hidden="true">
            {displayName.charAt(0).toUpperCase()}
          </span>
        </Link>
      </header>
      {/* This element scrolls, so a new one per page starts each page at the top. */}
      <main key={pathname} className="aquariums-content">
        <Outlet />
      </main>
      <nav className="aquariums-mobile-nav" aria-label="Main navigation">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `aquariums-mobile-nav__item${isActive ? ' is-active' : ''}`
            }
          >
            <span className="aquariums-mobile-nav__icon">
              <NavIcon name={item.icon} />
            </span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
