import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { tvPairingApi } from '../../lib/tv-pairing-api';
import { aquariumApi } from '../../lib/aquarium-api';
const TvQrScanner = lazy(() =>
  import('./TvQrScanner').then((module) => ({ default: module.TvQrScanner })),
);
import './TvManagerPage.css';

type TvSession = Awaited<ReturnType<typeof tvPairingApi.sessions>>['sessions'][number];

type Aquarium = Awaited<ReturnType<typeof aquariumApi.list>>[number];

export function TvManagerPage() {
  const navigate = useNavigate();
  const [scannerOpen, setScannerOpen] = useState(false);

  const [sessions, setSessions] = useState<TvSession[]>([]);
  const [aquariums, setAquariums] = useState<Aquarium[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');

  const [loading, setLoading] = useState(true);
  const [actionPending, setActionPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sessionResult, aquariumResult] = await Promise.all([
        tvPairingApi.sessions(),
        aquariumApi.list(),
      ]);

      const activeSessions = sessionResult.sessions.filter(
        (session) => session.isOnline && Date.parse(session.expiresAt) > Date.now(),
      );

      setSessions(activeSessions);
      setAquariums(aquariumResult);

      setSelectedSessionId((current) =>
        activeSessions.some((session) => session.id === current)
          ? current
          : activeSessions.length === 1
            ? activeSessions[0].id
            : '',
      );

      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load TV connections.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedSession = sessions.find((session) => session.id === selectedSessionId);

  const currentAquarium = aquariums.find((aquarium) => aquarium.id === selectedSession?.aquariumId);

  async function handleSwitchAquarium(aquariumId: string) {
    if (!selectedSession || actionPending) return;
    if (selectedSession.aquariumId === aquariumId) return;

    setActionPending(true);
    setError(null);

    try {
      await tvPairingApi.switchAquarium(selectedSession.id, aquariumId);

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch aquarium.');
    } finally {
      setActionPending(false);
    }
  }

  async function handleEndBroadcast() {
    if (!selectedSession || actionPending) return;

    if (!window.confirm('Disconnect this TV? You can scan its code again later.')) return;

    setActionPending(true);
    setError(null);

    try {
      await tvPairingApi.revoke(selectedSession.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect the TV.');
    } finally {
      setActionPending(false);
    }
  }

  const tvAddress = `${window.location.host}/tv`;

  return (
    <main className="tv-manager">
      <header className="tv-manager__header">
        <div className="tv-manager__header-icon">📺</div>

        <div className="tv-manager__header-content">
          <h1>TV</h1>
          <p>Watch your aquarium on the big screen</p>
        </div>
      </header>

      {loading ? (
        <p>Loading TV connections...</p>
      ) : (
        <>
          {error && (
            <div className="tv-manager__error" role="alert">
              <p>{error}</p>
              <button type="button" onClick={() => void load()}>
                Retry
              </button>
            </div>
          )}

          {sessions.length === 0 ? (
            <section className="tv-manager__card tv-manager__empty">
              <div className="tv-manager__icon">📺</div>

              <h2>Connect Your TV</h2>

              <ol>
                <li>
                  In your TV's browser, open <strong>{tvAddress}</strong>
                </li>
                <li>Scan the code you see on the TV.</li>
                <li>Tap the aquarium you want to watch.</li>
              </ol>

              <button
                type="button"
                className="tv-manager__primary"
                onClick={() => setScannerOpen(true)}
              >
                📷 Scan TV code
              </button>

              <small>Your phone's camera app can scan it too.</small>
            </section>
          ) : (
            <section className="tv-manager__card tv-manager__control">
              {sessions.length === 1 ? (
                <div className="tv-manager__status">
                  <span className="tv-manager__status-dot" />
                  TV connected
                </div>
              ) : (
                <div className="tv-manager__section">
                  <label htmlFor="tv-session">Choose a TV</label>

                  <select
                    id="tv-session"
                    value={selectedSessionId}
                    onChange={(event) => {
                      setSelectedSessionId(event.target.value);
                    }}
                  >
                    <option value="">Choose a TV</option>

                    {sessions.map((session, index) => (
                      <option key={session.id} value={session.id}>
                        TV {index + 1}:{' '}
                        {aquariums.find((item) => item.id === session.aquariumId)?.name ??
                          'Unknown Aquarium'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedSession ? (
                <>
                  <div className="tv-manager__section">
                    <span className="tv-manager__label">On TV now</span>

                    <button
                      type="button"
                      className="tv-manager__current"
                      onClick={() =>
                        navigate(`/aquariums/${encodeURIComponent(selectedSession.aquariumId)}`)
                      }
                    >
                      <span className="tv-manager__fish-icon">🐠</span>

                      <span className="tv-manager__current-info">
                        <strong>{currentAquarium?.name ?? 'My Aquarium'}</strong>
                        <small>Open Aquarium</small>
                      </span>

                      <span aria-hidden="true">›</span>
                    </button>
                  </div>

                  <div className="tv-manager__section">
                    <h2>Show another aquarium</h2>

                    <p className="tv-manager__description">Tap an aquarium to put it on this TV.</p>

                    <div className="tv-manager__aquarium-list">
                      {aquariums.map((aquarium) => {
                        const onTv = selectedSession.aquariumId === aquarium.id;

                        return (
                          <button
                            key={aquarium.id}
                            type="button"
                            className={[
                              'tv-manager__aquarium-option',
                              onTv ? 'tv-manager__aquarium-option--selected' : '',
                            ].join(' ')}
                            aria-pressed={onTv}
                            disabled={actionPending}
                            onClick={() => void handleSwitchAquarium(aquarium.id)}
                          >
                            <span className="tv-manager__fish-icon">🐠</span>

                            <span className="tv-manager__aquarium-info">
                              <strong>{aquarium.name}</strong>

                              {onTv && <small className="tv-manager__on-tv">On TV</small>}
                            </span>

                            <span className="tv-manager__radio">{onTv ? '✓' : ''}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="tv-manager__actions">
                    <button
                      type="button"
                      className="tv-manager__primary"
                      onClick={() => setScannerOpen(true)}
                    >
                      📷 Connect another TV
                    </button>

                    <button
                      type="button"
                      className="tv-manager__end"
                      disabled={actionPending}
                      onClick={() => void handleEndBroadcast()}
                    >
                      Disconnect TV
                    </button>
                  </div>
                </>
              ) : (
                <p className="tv-manager__description">
                  Choose a TV above to change what it shows.
                </p>
              )}
            </section>
          )}
        </>
      )}

      {scannerOpen && (
        <Suspense fallback={<p role="status">Loading QR scanner…</p>}>
          <TvQrScanner
            onClose={() => setScannerOpen(false)}
            onScanned={(path) => {
              setScannerOpen(false);
              navigate(path);
            }}
          />
        </Suspense>
      )}
    </main>
  );
}
