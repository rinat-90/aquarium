import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { lastUsedFirst } from '../../lib/last-used-first';
import { tvPairingApi } from '../../lib/tv-pairing-api';
import { aquariumApi } from '../../lib/aquarium-api';
const TvQrScanner = lazy(() =>
  import('./TvQrScanner').then((module) => ({ default: module.TvQrScanner })),
);
import { AquariumWindow } from '../../components/AquariumWindow/AquariumWindow';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { Icon } from '../../components/ui/Icon';
import { TvManagerSkeleton, TvScannerSkeleton } from '../../components/skeletons/PageSkeletons';
import { errorText, t } from '../../i18n';
import { rich } from '../../i18n/rich';
import './TvManagerPage.css';

type TvSession = Awaited<ReturnType<typeof tvPairingApi.sessions>>['sessions'][number];

type Aquarium = Awaited<ReturnType<typeof aquariumApi.list>>[number];

/** A TV showing the person's own aquarium: what they will get. */
function TvPicture({ aquarium }: { aquarium: Aquarium | undefined }) {
  return (
    <div className="tv-picture" aria-hidden="true">
      <div className="tv-picture__screen">
        <AquariumWindow
          aquarium={aquarium ?? { appearance: null, themeId: 'sunny-reef', fish: [] }}
          sizes="(max-width: 900px) 100vw, 640px"
          eager
        />
      </div>
    </div>
  );
}

export function TvManagerPage() {
  const navigate = useNavigate();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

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
      setError(errorText(err, t('Failed to load TV connections.')));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedSession = sessions.find((session) => session.id === selectedSessionId);

  async function handleSwitchAquarium(aquariumId: string) {
    if (!selectedSession || actionPending) return;
    if (selectedSession.aquariumId === aquariumId) return;

    setActionPending(true);
    setError(null);

    try {
      await tvPairingApi.switchAquarium(selectedSession.id, aquariumId);

      await load();
    } catch (err) {
      setError(errorText(err, t('Failed to switch aquarium.')));
    } finally {
      setActionPending(false);
    }
  }

  async function handleDisconnect() {
    if (!selectedSession) return;

    await tvPairingApi.revoke(selectedSession.id);
    await load();
  }

  const tvAddress = `${window.location.host}/tv`;

  return (
    <div className="tv-manager">
      <header className="page-head">
        <h1>{sessions.length > 0 ? t('On your TV') : t('Watch on your TV')}</h1>
      </header>

      {error && (
        <div className="tv-manager__error" role="alert">
          <p className="ui-error">{error}</p>
          <Button variant="secondary" onClick={() => void load()}>
            {t('Try again')}
          </Button>
        </div>
      )}

      {loading ? (
        <TvManagerSkeleton />
      ) : sessions.length === 0 ? (
        <section className="tv-connect">
          <TvPicture aquarium={lastUsedFirst(aquariums)[0]} />
          <div>
            <ol>
              <li>
                {rich(
                  'Open <strong>{address}</strong> in the browser on your TV.',
                  { strong: (words) => <strong>{words}</strong> },
                  { address: tvAddress },
                )}
              </li>
              <li>{t('Scan the code that appears there.')}</li>
              <li>{t('Choose the aquarium to show.')}</li>
            </ol>
            <Button onClick={() => setScannerOpen(true)}>
              <Icon name="camera" size={20} />
              {t('Scan the TV code')}
            </Button>
            <p className="tv-connect__hint">{t("Your phone's camera app can scan it too.")}</p>
          </div>
        </section>
      ) : (
        <>
          {sessions.length > 1 && (
            <div className="tv-manager__choice">
              <label className="ui-label" htmlFor="tv-session">
                {t('Which TV?')}
              </label>
              <select
                id="tv-session"
                className="ui-native-select"
                value={selectedSessionId}
                onChange={(event) => {
                  setSelectedSessionId(event.target.value);
                }}
              >
                <option value="">{t('Choose a TV')}</option>
                {sessions.map((session, index) => (
                  <option key={session.id} value={session.id}>
                    {t('TV {number}', { number: index + 1 })}:{' '}
                    {aquariums.find((item) => item.id === session.aquariumId)?.name ??
                      t('Unknown aquarium')}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedSession && (
            <>
              <p className="tv-manager__description">
                {t('Tap an aquarium to show it on the TV.')}
              </p>
              <div className="tv-choices">
                {aquariums.map((aquarium) => {
                  const onTv = selectedSession.aquariumId === aquarium.id;

                  return (
                    <button
                      key={aquarium.id}
                      type="button"
                      className={`tv-choices__item${onTv ? ' is-on-tv' : ''}`}
                      aria-pressed={onTv}
                      disabled={actionPending}
                      onClick={() => void handleSwitchAquarium(aquarium.id)}
                    >
                      <AquariumWindow aquarium={aquarium} sizes="(max-width: 720px) 50vw, 300px" />
                      <span className="tv-choices__label">
                        <strong>{aquarium.name}</strong>
                        {onTv && <span className="tv-choices__on">{t('On TV now')}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="tv-manager__actions">
            <Button variant="secondary" onClick={() => setScannerOpen(true)}>
              <Icon name="camera" size={20} />
              {t('Connect another TV')}
            </Button>
            {selectedSession && (
              <Button
                variant="danger"
                disabled={actionPending}
                onClick={() => setDisconnectOpen(true)}
              >
                {t('Disconnect this TV')}
              </Button>
            )}
          </div>
        </>
      )}

      {disconnectOpen && (
        <ConfirmModal
          title={t('Disconnect this TV?')}
          message={t('The TV stops showing your aquarium. To use it again, scan its code.')}
          confirmLabel={t('Disconnect')}
          onConfirm={handleDisconnect}
          onClose={() => setDisconnectOpen(false)}
        />
      )}

      {scannerOpen && (
        <Suspense fallback={<TvScannerSkeleton />}>
          <TvQrScanner
            onClose={() => setScannerOpen(false)}
            onScanned={(path) => {
              setScannerOpen(false);
              navigate(path);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
