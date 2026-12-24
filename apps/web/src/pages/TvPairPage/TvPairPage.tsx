import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';

import { aquariumApi, type ApiAquarium } from '../../lib/aquarium-api';
import { TvApiError, tvPairingApi } from '../../lib/tv-pairing-api';
import { authClient } from '../../lib/auth-client';
import { loginPath, signupPath } from '../../lib/safe-redirect';

import { AquariumWindow } from '../../components/AquariumWindow/AquariumWindow';
import { TvChoicesSkeleton } from '../../components/skeletons/PageSkeletons';
import { errorText, t } from '../../i18n';
import { rich } from '../../i18n/rich';
import '../../components/ui/ui.css';
import '../TvManagerPage/TvManagerPage.css';
import './TvPairPage.css';

export function TvPairPage() {
  const { code = '' } = useParams<{ code: string }>();

  const [aquariums, setAquariums] = useState<ApiAquarium[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [connected, setConnected] = useState<ApiAquarium | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const session = await authClient.getSession({ query: {} });

      if (!session.data?.user) {
        setNeedsLogin(true);
        // Without this the code still works, only for less time.
        void tvPairingApi.hold(code).catch(() => undefined);
        return;
      }

      setNeedsLogin(false);
      setAquariums(await aquariumApi.list());
    } catch (err) {
      setError(errorText(err, t('Could not load aquariums.')));
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  async function connect(aquarium: ApiAquarium) {
    if (connectingId || !code) return;

    setConnectingId(aquarium.id);
    setError(null);

    try {
      await tvPairingApi.approve(code, aquarium.id);
      setConnected(aquarium);
    } catch (err) {
      if (err instanceof TvApiError && err.status === 409) {
        setError(t('This code has expired. Scan the new code on your TV.'));
      } else {
        setError(errorText(err, t('Could not connect the TV.')));
      }
    } finally {
      setConnectingId(null);
    }
  }

  return (
    <main className="tv-pair">
      <section className="tv-pair__content">
        <h1>{connected ? t('Your TV is connected') : t('Connect your TV')}</h1>

        {connected ? (
          <>
            <p>
              {t('{aquarium} will appear on the TV in a moment.', { aquarium: connected.name })}
            </p>

            <Link
              className="ui-button ui-button--primary"
              to={`/aquariums/${encodeURIComponent(connected.id)}`}
            >
              {t('Open {aquarium}', { aquarium: connected.name })}
            </Link>
          </>
        ) : loading ? (
          <TvChoicesSkeleton />
        ) : needsLogin ? (
          <>
            <p>{t('Sign in to show your aquarium on this TV, or create one for free.')}</p>

            <Link
              className="ui-button ui-button--primary"
              to={loginPath(`/tv/pair/${encodeURIComponent(code)}`)}
            >
              {t('Sign in')}
            </Link>
            <Link
              className="ui-button ui-button--secondary"
              to={signupPath(`/tv/pair/${encodeURIComponent(code)}`)}
            >
              {t('Create an account')}
            </Link>
          </>
        ) : (
          <>
            {aquariums.length > 0 && <p>{t('Tap the aquarium you want to see on the TV.')}</p>}

            <div className="tv-choices">
              {aquariums.map((aquarium) => (
                <button
                  key={aquarium.id}
                  type="button"
                  className="tv-choices__item"
                  disabled={connectingId !== null}
                  onClick={() => void connect(aquarium)}
                >
                  <AquariumWindow aquarium={aquarium} sizes="(max-width: 720px) 50vw, 300px" />
                  <span className="tv-choices__label">
                    <strong>{aquarium.name}</strong>
                    {connectingId === aquarium.id && <span>{t('Connecting…')}</span>}
                  </span>
                </button>
              ))}
            </div>

            {error && (
              <div className="tv-manager__error" role="alert">
                <p className="ui-error">{error}</p>
                {aquariums.length === 0 && (
                  <button
                    type="button"
                    className="ui-button ui-button--secondary"
                    onClick={() => void load()}
                  >
                    {t('Try again')}
                  </button>
                )}
              </div>
            )}

            {aquariums.length === 0 && !error && (
              <p>
                {rich("You don't have an aquarium yet. <create>Create one</create> first.", {
                  create: (words) => <Link to="/aquariums">{words}</Link>,
                })}
              </p>
            )}
          </>
        )}
      </section>
    </main>
  );
}
