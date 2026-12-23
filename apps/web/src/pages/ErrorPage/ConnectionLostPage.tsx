import { Button } from '../../components/ui/Button';
import './ErrorPage.css';

/** Shown when the server did not answer, so it is not known who is asking. */
export function ConnectionLostPage({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="error-page">
      <img src="/drawarium-header.webp" alt="Drawarium" />
      <h1>Can't reach your aquariums</h1>
      <p>Check your internet connection and try again.</p>
      <div className="error-page__actions">
        <Button onClick={onRetry}>Try again</Button>
      </div>
    </main>
  );
}
