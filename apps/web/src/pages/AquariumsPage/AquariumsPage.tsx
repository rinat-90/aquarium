import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';

import { aquariumApi, type ApiAquarium } from '../../lib/aquarium-api';
import { onboardingApi } from '../../lib/onboarding-api';
import { tvPairingApi } from '../../lib/tv-pairing-api';
import { firstFishName, readFirstFish } from '../../lib/first-fish';
import { findWaitingFish } from '../../lib/waiting-fish';
import { saveAquariumAppearance } from '../../lib/save-aquarium-appearance';
import { packOfTheme } from '@aquarium/aquarium-engine/packs';
import { usePacks } from '../../lib/packs-api';
import { AQUARIUM_THEMES } from '../../features/aquarium-customization/themeRegistry';
import { DEFAULT_AQUARIUM_CUSTOMIZATION } from '../../features/aquarium-customization/types';

import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { InstallHint } from '../../components/InstallHint/InstallHint';
import { MakeFishOptions } from '../../components/MakeFish/MakeFishOptions';
import { Modal } from '../../components/ui/Modal';
import { AquariumCard } from './AquariumCard';
import { WaitingFish } from './WaitingFish';
import { lastUsedFirst } from '../../lib/last-used-first';
import { useLiveCard } from './useLiveCard';

import { AquariumsSkeleton } from '../../components/skeletons/PageSkeletons';
import './AquariumsPage.css';

const BROADCAST_REFRESH_INTERVAL = 10_000;

export function AquariumsPage() {
  const navigate = useNavigate();

  const [aquariums, setAquariums] = useState<ApiAquarium[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [completingOnboarding, setCompletingOnboarding] = useState(false);

  const [broadcastAquariumIds, setBroadcastAquariumIds] = useState<Set<string>>(new Set());

  const [firstFish, setFirstFish] = useState(readFirstFish);

  const [createOpen, setCreateOpen] = useState(false);
  const [newAquariumName, setNewAquariumName] = useState('');
  const [creating, setCreating] = useState(false);
  // null starts from an empty aquarium.
  const { isLocked } = usePacks();
  const [starterThemeId, setStarterThemeId] = useState<string | null>(AQUARIUM_THEMES[0].id);
  const [createError, setCreateError] = useState<string | null>(null);

  function openCreateModal() {
    setNewAquariumName(aquariums.length === 0 ? 'My Aquarium' : `Aquarium ${aquariums.length + 1}`);
    setStarterThemeId(AQUARIUM_THEMES[0].id);
    setCreateError(null);
    setCreateOpen(true);
  }

  function closeCreateModal() {
    if (creating) return;

    setCreateOpen(false);
    setNewAquariumName('');
    setCreateError(null);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = newAquariumName.trim();

    if (!name || name.length > 100 || creating) return;

    setCreating(true);
    setCreateError(null);

    try {
      const aquarium = await aquariumApi.create(name);
      const starter = AQUARIUM_THEMES.find((theme) => theme.id === starterThemeId);
      const appearance = starter
        ? { ...DEFAULT_AQUARIUM_CUSTOMIZATION, ...starter.appearance, themeId: starter.id }
        : { ...DEFAULT_AQUARIUM_CUSTOMIZATION, themeId: null, bubbles: 'none' as const };

      // Creation uses the existing POST endpoint, then saves initial appearance.
      try {
        await saveAquariumAppearance(aquarium.id, appearance);
      } catch (appearanceError) {
        // The aquarium already exists: don't retry creation and duplicate it.
        console.error('Could not save initial aquarium appearance:', appearanceError);
      }
      setCreateOpen(false);
      navigate(`/aquariums/${encodeURIComponent(aquarium.id)}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create aquarium');
    } finally {
      setCreating(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadAquariums() {
      setLoading(true);
      setError(null);

      try {
        const [items, status, fish] = await Promise.all([
          aquariumApi.list(),
          onboardingApi.get(),
          findWaitingFish(),
        ]);

        if (!cancelled) {
          setAquariums(items);
          setFirstFish(fish);
          setOnboardingCompleted(status.onboardingCompleted);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load aquariums');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadAquariums();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let requestInProgress = false;

    async function loadBroadcastStatus() {
      if (requestInProgress) return;

      requestInProgress = true;

      try {
        const result = await tvPairingApi.sessions();

        if (cancelled) return;

        const now = Date.now();

        const activeAquariumIds = new Set(
          result.sessions
            .filter((session) => session.isOnline && Date.parse(session.expiresAt) > now)
            .map((session) => session.aquariumId),
        );

        setBroadcastAquariumIds(activeAquariumIds);
      } catch (err) {
        // Broadcast status is optional metadata.
        // Don't prevent the aquarium list from loading.
        console.error('Failed to load TV broadcast status:', err);

        if (!cancelled) {
          setBroadcastAquariumIds(new Set());
        }
      } finally {
        requestInProgress = false;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void loadBroadcastStatus();
      }
    }

    void loadBroadcastStatus();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadBroadcastStatus();
      }
    }, BROADCAST_REFRESH_INTERVAL);

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;

      window.clearInterval(intervalId);

      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Completing the first fish is a durable onboarding milestone. The fish is
  // already persisted by the existing creator; when the user returns to this
  // dashboard, persist completion once (without blocking the aquarium list).
  useEffect(() => {
    if (loading || onboardingCompleted !== false) return;
    if (!aquariums.some((aquarium) => aquarium.fish.length > 0)) return;

    let cancelled = false;
    void onboardingApi
      .complete()
      // Two fish may have moved in to keep the first one company.
      .then(() => aquariumApi.list())
      .then((items) => {
        if (cancelled) return;
        setAquariums(items);
        setOnboardingCompleted(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) console.error('Could not complete Drawarium onboarding:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [aquariums, loading, onboardingCompleted]);

  async function skipOnboarding() {
    if (completingOnboarding) return;
    setCompletingOnboarding(true);
    setOnboardingError(null);
    try {
      await onboardingApi.complete();
      // Two fish have moved in, so that the aquarium is not empty.
      setAquariums(await aquariumApi.list());
      setOnboardingCompleted(true);
    } catch (err) {
      setOnboardingError(err instanceof Error ? err.message : 'Could not save your preference');
    } finally {
      setCompletingOnboarding(false);
    }
  }

  // The API provisions a decorated default aquarium for every new account.
  // Treat it as the first aquarium instead of asking the user to create a duplicate.
  // Only show the introduction while the server says onboarding is incomplete.
  const starterAquarium =
    aquariums.length === 1 && aquariums[0].isDefault && aquariums[0].fish.length === 0
      ? aquariums[0]
      : null;
  const showWelcome =
    !loading &&
    !error &&
    onboardingCompleted === false &&
    (aquariums.length === 0 || starterAquarium !== null);

  // Made before signing in. It moves into the first, still empty aquarium.
  const waitingFish = starterAquarium ? firstFish : null;

  // The aquarium used last comes first, in the largest window.
  const ordered = lastUsedFirst(aquariums);
  const showGrid = !loading && aquariums.length > 0 && !showWelcome;
  const { gridRef, liveId } = useLiveCard(showGrid && !createOpen);

  return (
    <>
      {!showWelcome && (
        <header className="page-head">
          <h1>My aquariums</h1>
          <Button variant="secondary" onClick={openCreateModal}>
            <Icon name="plus" size={18} />
            New aquarium
          </Button>
        </header>
      )}

      {error && (
        <p className="ui-error page-note" role="alert">
          {error}
        </p>
      )}

      {showWelcome && (
        <section className="aquariums-welcome">
          <div className="aquariums-welcome__intro">
            <h1>
              {waitingFish
                ? `${firstFishName(waitingFish)} is ready to move in.`
                : 'Draw a fish. Watch it swim.'}
            </h1>
            {!waitingFish && (
              <p>
                {starterAquarium
                  ? 'Your aquarium is ready. How do you want to make your first fish?'
                  : 'Start with an aquarium for your fish to live in.'}
              </p>
            )}
          </div>
          {starterAquarium && waitingFish && (
            <>
              <WaitingFish fish={waitingFish} aquariums={[starterAquarium]} />
              <h2>Or make another fish first</h2>
            </>
          )}
          {starterAquarium && <MakeFishOptions aquariumId={starterAquarium.id} />}
          <div className="aquariums-welcome__actions">
            {starterAquarium ? (
              <Button
                variant="secondary"
                onClick={() =>
                  navigate(`/aquariums/${encodeURIComponent(starterAquarium.id)}?decorate=1`)
                }
              >
                Decorate the aquarium first
              </Button>
            ) : (
              <Button onClick={openCreateModal}>Create my first aquarium</Button>
            )}
            <Button
              variant="ghost"
              disabled={completingOnboarding}
              onClick={() => void skipOnboarding()}
            >
              {completingOnboarding ? 'Saving…' : 'Skip'}
            </Button>
          </div>
          {onboardingError && (
            <p className="ui-error" role="alert">
              {onboardingError}
            </p>
          )}
        </section>
      )}

      {showGrid && firstFish && (
        <section className="aquariums-waiting" aria-labelledby="waiting-fish-title">
          <h2 id="waiting-fish-title">{firstFishName(firstFish)} is ready to move in</h2>
          <WaitingFish
            fish={firstFish}
            aquariums={aquariums}
            onDiscard={() => setFirstFish(null)}
          />
        </section>
      )}

      {loading ? (
        <AquariumsSkeleton />
      ) : showGrid ? (
        <div className="aquariums-grid" ref={gridRef}>
          {ordered.map((aquarium, index) => (
            <AquariumCard
              key={aquarium.id}
              aquarium={aquarium}
              featured={index === 0}
              live={aquarium.id === liveId}
              isBroadcasting={broadcastAquariumIds.has(aquarium.id)}
            />
          ))}
        </div>
      ) : null}

      {showGrid && <InstallHint closable />}

      <Modal
        open={createOpen}
        title="New aquarium"
        onClose={closeCreateModal}
        footer={
          <>
            <Button variant="ghost" disabled={creating} onClick={closeCreateModal}>
              Cancel
            </Button>

            <Button
              type="submit"
              form="dashboard-create-aquarium-form"
              disabled={creating || !newAquariumName.trim() || newAquariumName.trim().length > 100}
            >
              {creating ? 'Creating…' : 'Create aquarium'}
            </Button>
          </>
        }
      >
        <form id="dashboard-create-aquarium-form" onSubmit={(event) => void handleCreate(event)}>
          <label className="ui-label" htmlFor="dashboard-aquarium-name">
            Name
          </label>

          <input
            id="dashboard-aquarium-name"
            className="ui-input"
            autoFocus
            required
            maxLength={100}
            placeholder="e.g. Coral Paradise"
            value={newAquariumName}
            onChange={(event) => {
              setNewAquariumName(event.target.value);
            }}
            disabled={creating}
          />

          <fieldset className="aquariums-create-choices" disabled={creating}>
            <legend>Choose a look. You can change it later.</legend>
            <div className="aquariums-create-choices__grid">
              {[...AQUARIUM_THEMES.filter((theme) => !isLocked(packOfTheme(theme.id))), null].map(
                (theme) => {
                  const themeId = theme?.id ?? null;
                  return (
                    <label
                      key={themeId ?? 'empty'}
                      className={`aquariums-create-choice${starterThemeId === themeId ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="aquarium-start"
                        checked={starterThemeId === themeId}
                        onChange={() => setStarterThemeId(themeId)}
                      />
                      {theme?.preview ? (
                        <img src={theme.preview} alt="" />
                      ) : (
                        <span className="aquariums-create-choice__empty" />
                      )}
                      {theme?.name ?? 'Empty'}
                    </label>
                  );
                },
              )}
            </div>
          </fieldset>

          {createError && (
            <p className="ui-error" role="alert">
              {createError}
            </p>
          )}
        </form>
      </Modal>
    </>
  );
}
