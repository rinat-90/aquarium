import { Link } from 'react-router';
import './SiteFooter.css';

/** The last line of every page that needs no account. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>© {new Date().getFullYear()} Drawarium</span>
      <nav aria-label="About Drawarium">
        <Link to="/coloring-pages">Coloring pages</Link>
        <Link to="/feedback">Feedback</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/login">Sign in</Link>
      </nav>
    </footer>
  );
}
