import { Suspense, useState, type CSSProperties } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { readFirstFish } from '../../lib/first-fish';
import { RESIDENTS, visitorFish } from '../WelcomeTank/welcomeFish';
import { WelcomeTank } from '../WelcomeTank/WelcomeTank';
import { LanguageSwitch } from '../LanguageSwitch/LanguageSwitch';
import { AuthFormSkeleton } from '../skeletons/PageSkeletons';
import '../ui/ui.css';
import './AuthScreen.css';

/** In the open water around the ship. */
const FISH_PLACES: CSSProperties[] = [
  { left: '12%', top: '22%', width: '24%' },
  { left: '70%', top: '34%', width: '13%' },
  { left: '10%', top: '56%', width: '14%' },
  { left: '56%', top: '14%', width: '13%' },
  { left: '36%', top: '36%', width: '24%' },
];

/**
 * Signing in, signing up, and everything around passwords and email.
 * One layout for all of them, so the aquarium swims on from page to page.
 */
export function AuthLayout() {
  const { pathname } = useLocation();
  // The fish drawn on the landing page swims here too.
  const [fish] = useState(() => {
    const drawn = readFirstFish();
    return drawn ? [...RESIDENTS, visitorFish(drawn)] : RESIDENTS;
  });

  return (
    <main className="auth-page">
      <div className="auth-view">
        <WelcomeTank fish={fish} places={FISH_PLACES} />
      </div>
      <div className="auth-side">
        <div className="auth-content">
          <Link className="auth-logo" to="/">
            <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
          </Link>
          <Suspense fallback={<AuthFormSkeleton pathname={pathname} />}>
            <Outlet />
          </Suspense>
          <LanguageSwitch className="auth-language" />
        </div>
      </div>
    </main>
  );
}
