import './ErrorPage.css';

/** Shown for an unknown address, or when a page fails to load or crashes. */
export function ErrorPage({ notFound = false }: { notFound?: boolean }) {
  return (
    <main className="error-page">
      <img src="/drawarium-header.webp" alt="Drawarium" />
      <h1>{notFound ? 'This page swam away' : 'Something went wrong'}</h1>
      <p>
        {notFound
          ? "We couldn't find anything at this address."
          : 'The page could not be shown. Reloading usually helps.'}
      </p>
      <div className="error-page__actions">
        {!notFound && (
          <button type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        )}
        {/* A full page load, so that a crashed app starts afresh. */}
        <a href="/aquariums">Go to My Aquariums</a>
      </div>
    </main>
  );
}
