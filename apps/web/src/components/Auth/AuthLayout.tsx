import type { ReactNode } from 'react';
import { Link } from 'react-router';
import '../ui/ui.css';
import './AuthScreen.css';

/** Signing in, signing up, and everything around passwords and email. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-view" aria-hidden="true" />
      <div className="auth-side">
        <div className="auth-content">
          <Link className="auth-logo" to="/">
            <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
          </Link>
          {children}
        </div>
      </div>
    </main>
  );
}
