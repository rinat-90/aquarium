import '../../components/ui/ui.css';
import './ErrorPage.css';
import { t } from '../../i18n';

/** Shown for an unknown address, or when a page fails to load or crashes. */
export function ErrorPage({ notFound = false }: { notFound?: boolean }) {
  return (
    <main className="error-page">
      <img src="/drawarium-header.webp" alt="Drawarium" />
      <h1>{notFound ? t('This page swam away') : t('Something went wrong')}</h1>
      <p>
        {notFound
          ? t("We couldn't find anything at this address.")
          : t('The page could not be shown. Reloading usually helps.')}
      </p>
      <div className="error-page__actions">
        {!notFound && (
          <button
            type="button"
            className="ui-button ui-button--primary"
            onClick={() => window.location.reload()}
          >
            {t('Reload')}
          </button>
        )}
        {/* A full page load, so that a crashed app starts afresh. */}
        <a
          className={`ui-button ui-button--${notFound ? 'primary' : 'secondary'}`}
          href="/aquariums"
        >
          {t('Go to my aquariums')}
        </a>
      </div>
    </main>
  );
}
