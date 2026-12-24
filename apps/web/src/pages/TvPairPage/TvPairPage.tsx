import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';

import { aquariumApi, type ApiAquarium } from '../../lib/aquarium-api';
import { TvApiError, tvPairingApi } from '../../lib/tv-pairing-api';
import { authClient } from '../../lib/auth-client';
import { firstFishName, readFirstFish } from '../../lib/first-fish';
import { loginPath, signupPath } from '../../lib/safe-redirect';
import { findWaitingFish } from '../../lib/waiting-fish';

import { AquariumWindow } from '../../components/AquariumWindow/AquariumWindow';
import { WaitingFish } from '../AquariumsPage/WaitingFish';
import { TvChoicesSkeleton } from '../../components/skeletons/PageSkeletons';
import '../../components/ui/ui.css';
import '../TvManagerPage/TvManagerPage.css';
import '../AquariumsPage/AquariumsPage.css';
import './TvPairPage.css';

export function TvPairPage() {
  const { code = '' } = useParams<{ code: string }>();

  const [aquariums, setAquariums] = useState<ApiAquarium[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [connected, setConnected] = useState<ApiAquarium | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Made before signing up. Otherwise the TV would show an empty aquarium.
  const [firstFish, setFirstFish] = useState(readFirstFish);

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
      const [items, fish] = await Promise.all([aquariumApi.list(), findWaitingFish()]);
      setAquariums(items);
      setFirstFish(fish);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load aquariums.');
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
        setError('This code has expired. Scan the new code on your TV.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not connect the TV.');
      }
    } finally {
      setConnectingId(null);
    }
  }

  return (
    <main className="tv-pair">
      <section className="tv-pair__content">
        <h1>{connected ? 'Your TV is connected' : 'Connect your TV'}</h1>

        {connected ? (
          <>
            <p>{connected.name} will appear on the TV in a moment.</p>

            {firstFish && (
              <>
                <h2>{firstFishName(firstFish)} is ready to move in</h2>
                <WaitingFish fish={firstFish} aquariums={[connected]} />
              </>
            )}

            <Link
              className={`ui-button ui-button--${firstFish ? 'secondary' : 'primary'}`}
              to={`/aquariums/${encodeURIComponent(connected.id)}`}
            >
              Open {connected.name}
            </Link>
          </>
        ) : loading ? (
          <TvChoicesSkeleton />
        ) : needsLogin ? (
          <>
            <p>Sign in to show your aquarium on this TV, or create one for free.</p>

            <Link
              className="ui-button ui-button--primary"
              to={loginPath(`/tv/pair/${encodeURIComponent(code)}`)}
            >
              Sign in
            </Link>
            <Link
              className="ui-button ui-button--secondary"
              to={signupPath(`/tv/pair/${encodeURIComponent(code)}`)}
            >
              Create an account
            </Link>
          </>
        ) : (
          <>
            {aquariums.length > 0 && <p>Tap the aquarium you want to see on the TV.</p>}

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
                    {connectingId === aquarium.id && <span>Connecting…</span>}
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
                    Try again
                  </button>
                )}
              </div>
            )}

            {aquariums.length === 0 && !error && (
              <p>
                You don't have an aquarium yet. <Link to="/aquariums">Create one</Link> first.
              </p>
            )}
          </>
        )}
      </section>
    </main>
  );
}
