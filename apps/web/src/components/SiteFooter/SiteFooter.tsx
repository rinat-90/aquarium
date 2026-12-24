import { Link } from 'react-router';
import { CONTACT_EMAIL } from '../../config/contact';
import './SiteFooter.css';

/** The last line of every page that needs no account. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>© {new Date().getFullYear()} Drawarium</span>
      <nav aria-label="About Drawarium">
        <Link to="/coloring-pages">Coloring pages</Link>
        <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/login">Sign in</Link>
      </nav>
    </footer>
  );
}
