import { Link } from 'react-router';
import { CONTACT_EMAIL } from '../../config/contact';
import { t } from '../../i18n';
import { LanguageSwitch } from '../LanguageSwitch/LanguageSwitch';
import './SiteFooter.css';

/** The last line of every page that needs no account. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>© {new Date().getFullYear()} Drawarium</span>
      <nav aria-label={t('About Drawarium')}>
        <Link to="/coloring-pages">{t('Coloring pages')}</Link>
        <a href={`mailto:${CONTACT_EMAIL}`}>{t('Contact')}</a>
        <Link to="/privacy">{t('Privacy')}</Link>
        <Link to="/terms">{t('Terms')}</Link>
        <Link to="/login">{t('Sign in')}</Link>
        <LanguageSwitch />
      </nav>
    </footer>
  );
}
