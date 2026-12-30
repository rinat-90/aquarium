import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { missingPacks } from '@aquarium/aquarium-engine/packs';
import { canGrow } from '@aquarium/aquarium-engine/growth';
import { socket } from '../../lib/socket';

import { aquariumApi, fishApi, type AquariumAmbience } from '../../lib/aquarium-api';

import { ThreeAquariumView } from '../../components/Aquarium3D/ThreeAquariumView';
import { AquariumAppearanceEditor } from '../../components/AquariumAppearanceEditor/AquariumAppearanceEditor';
import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../../features/aquarium-customization/types';
import type { DecorationPlace } from '../../features/aquarium-customization/decorationPlace';
import { useAquarium } from '../../hooks/useAquarium';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import { AquariumHUD } from '../../components/AquariumHUD/AquariumHUD';
import { FishPanel } from '../../components/FishPanel/FishPanel';

import { Button } from '../../components/ui/Button';
import { SceneSkeleton } from '../../components/skeletons/PageSkeletons';
import './AquariumPage.css';
import { AquariumSettingsPanel } from '../../components/FishPanel/AquariumSettingsPanel';
import { useAquariumTouch } from '../../hooks/useAquariumTouch';
import { useLiveAquariumFish } from '../../hooks/useLiveAquariumFish';
import { useMovementLink } from '../../hooks/useMovementLink';
import { tvPairingApi } from '../../lib/tv-pairing-api';
import { saveAquariumAppearance } from '../../lib/save-aquarium-appearance';
import { FALLBACK_THEMES, fetchPublishedThemes } from '../../lib/content-themes';
import type { AquariumTheme } from '../../features/aquarium-customization/themeRegistry';

import { PackWindow } from '../../components/PackWindow/PackWindow';
import { keepTrial, readPackReturn, readTrial, withoutPackReturn } from '../../lib/pack-trial';
import { usePacks } from '../../lib/packs-api';
import { useOwnSound } from '../../features/ambience/useOwnSound';
import { useWaterSound } from '../../features/ambience/useWaterSound';
import { AquariumRemote } from '../../components/AquariumRemote/AquariumRemote';

import { MobileAquariumViewer } from '../../components/AquariumRemote/MobileAquariumViewer';

/** How long the first fish swims before anything covers the water. */
const FIRST_LOOK_MS = 6000;

export function AquariumPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const firstFishCelebration = searchParams.get('firstFish') === '1';
  // The fish is what people want to see first. The card comes after a moment.
  const [celebrationReady, setCelebrationReady] = useState(false);
  const dismissFirstFishCelebration = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('firstFish');
    setSearchParams(next, { replace: true });
  };
  const { id: aquariumId } = useParams<{ id: string }>();

  const {
    aquarium,
    aquariums,
    loading: aquariumLoading,
    error: aquariumError,
    notFound,
    refreshAquariums,
    changeAmbience,
  } = useAquarium(aquariumId);

  // Loads alongside the aquarium list, not after it.
  const { fish, setFish, loading: fishLoading, error: fishError } = useLiveAquariumFish(aquariumId);
  const loading = aquariumLoading || fishLoading;
  const { viewRef, sendTouch } = useAquariumTouch(aquariumId);
  const movement = useMovementLink(socket, aquariumId);
  const [selectedFishId, setSelectedFishId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fishCollectionOpen, setFishCollectionOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // The dashboard can link straight to decorating.
  const [appearanceOpen, setAppearanceOpen] = useState(() => searchParams.get('decorate') === '1');

  const [availableThemes, setAvailableThemes] = useState<readonly AquariumTheme[]>(FALLBACK_THEMES);

  useEffect(() => {
    let active = true;

    void fetchPublishedThemes()
      .then((themes) => {
        if (!active) return;
        // Keep bundled starter themes available when nothing is published yet.
        setAvailableThemes(themes.length > 0 ? themes : FALLBACK_THEMES);
      })
      .catch((error) => {
        console.warn('Failed to load published themes:', error);
        if (active) setAvailableThemes(FALLBACK_THEMES);
      });

    return () => {
      active = false;
    };
  }, []);

  const [appearance, setAppearance] = useState<AquariumCustomization>(
    DEFAULT_AQUARIUM_CUSTOMIZATION,
  );
  const [selectedDecorationId, setSelectedDecorationId] = useState<string | null>(null);
  const [appearanceSaving, setAppearanceSaving] = useState(false);
  const [appearanceSaveError, setAppearanceSaveError] = useState<string | null>(null);
  const hydratedAppearanceId = useRef<string | null>(null);
  const lastSavedAppearanceRef = useRef<AquariumCustomization>(DEFAULT_AQUARIUM_CUSTOMIZATION);

  const packs = usePacks();
  // Stripe, Google and Apple bring the person back to the pack they were getting.
  const [cameBack] = useState(() => readPackReturn(searchParams));
  const [shownPackId, setShownPackId] = useState(cameBack.packId);
  const shownPack = packs.packs.find((pack) => pack.id === shownPackId);
  const savedAppearance = { ...DEFAULT_AQUARIUM_CUSTOMIZATION, ...(aquarium?.appearance ?? {}) };
  // Something from a pack is being tried. It stays on this screen.
  const trying = missingPacks(packs.packs, appearance, savedAppearance, packs.owned).length > 0;

  // Preview edits on paired TVs without persisting every tap to PostgreSQL.
  // This is deliberately separate from the existing Done/save flow.
  useEffect(() => {
    if (!aquarium?.id || !appearanceOpen || trying) return;
    const aquariumId = aquarium.id;
    const timeout = window.setTimeout(() => {
      socket.emit('aquarium:appearance-preview', { aquariumId, appearance });
    }, 120);
    return () => window.clearTimeout(timeout);
  }, [aquarium?.id, appearance, appearanceOpen, trying]);

  const stopAppearancePreview = () => {
    if (!aquarium?.id) return;
    socket.emit('aquarium:appearance-preview', {
      aquariumId: aquarium.id,
      appearance: lastSavedAppearanceRef.current,
    });
  };

  // Sync persisted appearance from Expo/other clients. Do not overwrite
  // unsaved edits while the local appearance drawer is open.
  useEffect(() => {
    if (!aquarium) return;
    const firstLoad = hydratedAppearanceId.current === null;
    const switched = hydratedAppearanceId.current !== aquarium.id;
    if (!switched && appearanceOpen) return;
    hydratedAppearanceId.current = aquarium.id;
    const hydrated = {
      ...DEFAULT_AQUARIUM_CUSTOMIZATION,
      ...(aquarium.appearance ?? {}),
    };
    lastSavedAppearanceRef.current = hydrated;
    setAppearance((firstLoad && cameBack.packId && readTrial(aquarium.id).look) || hydrated);
    if (switched) {
      setAppearanceSaveError(null);
      if (!firstLoad) setAppearanceOpen(false);
    }
  }, [aquarium, appearanceOpen, cameBack]);

  useEffect(() => {
    if (!appearanceOpen) setSelectedDecorationId(null);
  }, [appearanceOpen]);

  useUnsavedChanges(
    // Leaving from the pack window, to pay or to sign in, keeps the changes.
    appearanceOpen &&
      !shownPackId &&
      JSON.stringify(appearance) !== JSON.stringify(savedAppearance),
  );

  const handleDecorationMove = (id: string, place: DecorationPlace) => {
    setAppearance((previous) => ({
      ...previous,
      decorationInstances: (previous.decorationInstances ?? []).map((decoration) =>
        decoration.id === id ? { ...decoration, ...place } : decoration,
      ),
    }));
    setAppearanceSaveError(null);
  };

  const handleSaveAppearance = async () => {
    if (!aquarium?.id || appearanceSaving) return;
    const id = aquarium.id;
    setAppearanceSaving(true);
    setAppearanceSaveError(null);
    try {
      await saveAquariumAppearance(id, appearance);
      if (activeAquariumId.current === id) {
        lastSavedAppearanceRef.current = appearance;
        setAppearanceOpen(false);
      }
    } catch (err) {
      if (activeAquariumId.current === id) {
        setAppearanceSaveError(
          err instanceof Error ? err.message : 'Could not save aquarium appearance.',
        );
      }
    } finally {
      setAppearanceSaving(false);
    }
  };

  const [endingBroadcast, setEndingBroadcast] = useState(false);

  // A new fish opens the aquarium itself, so people see it swim right away.
  const [mobileViewerOpen, setMobileViewerOpen] = useState(
    () => firstFishCelebration || searchParams.has('watch'),
  );

  const celebrationShown = firstFishCelebration && !fishLoading && fish.length > 0;
  useEffect(() => {
    if (!celebrationShown) return;
    const timer = window.setTimeout(() => setCelebrationReady(true), FIRST_LOOK_MS);
    return () => window.clearTimeout(timer);
  }, [celebrationShown]);

  // Use the hint once. Reloading later should not reopen the viewer.
  useEffect(() => {
    if (!searchParams.has('watch')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('watch');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');

    const update = () => setIsMobile(media.matches);

    update();
    media.addEventListener('change', update);

    return () => media.removeEventListener('change', update);
  }, []);

  const evening = aquarium?.eveningMode;
  const [ownSound, setOwnSound] = useOwnSound();
  const waterSound = useWaterSound({
    // The phone's remote is no aquarium to listen to.
    on: ownSound && (!isMobile || mobileViewerOpen),
    appearance,
    evening: evening ?? false,
  });

  const [renamedAquarium, setRenamedAquarium] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const aquariumName =
    renamedAquarium && renamedAquarium.id === aquarium?.id
      ? renamedAquarium.name
      : (aquarium?.name ?? 'My Aquarium');

  const activeAquariumId = useRef<string | null>(null);
  activeAquariumId.current = aquarium?.id ?? null;

  // The dashboard shows the aquarium that was used last first.
  const openedAquariumId = aquarium?.id;
  useEffect(() => {
    if (!openedAquariumId) return;
    aquariumApi.markOpened(openedAquariumId).catch((error: unknown) => {
      console.warn('Could not remember the opened aquarium:', error);
    });
  }, [openedAquariumId]);

  const [feedSequence, setFeedSequence] = useState(0);

  const [broadcastStatus, setBroadcastStatus] = useState<
    'loading' | 'live' | 'paused' | 'disconnected' | 'offline' | 'error'
  >('loading');

  const getBroadcastStatus = (
    sessions: Array<{ aquariumId: string; isOnline: boolean; pausedAt?: string | null }>,
    id: string,
  ) => {
    const assigned = sessions.filter((session) => session.aquariumId === id);
    if (assigned.length === 0) return 'offline' as const;
    if (assigned.some((session) => session.isOnline && !session.pausedAt)) return 'live' as const;
    if (assigned.every((session) => Boolean(session.pausedAt))) return 'paused' as const;
    return 'disconnected' as const;
  };

  useEffect(() => {
    if ((!settingsOpen && !isMobile) || !aquarium?.id) return;

    let cancelled = false;
    const id = aquarium.id;

    async function refreshBroadcastStatus() {
      try {
        const { sessions } = await tvPairingApi.sessions();

        if (cancelled) return;

        setBroadcastStatus(getBroadcastStatus(sessions, id));
      } catch {
        if (!cancelled) setBroadcastStatus('error');
      }
    }

    setBroadcastStatus('loading');
    void refreshBroadcastStatus();

    // Fallback refresh while the settings panel is open.
    const interval = window.setInterval(refreshBroadcastStatus, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [settingsOpen, isMobile, aquarium?.id]);

  const [feedCooldownUntil, setFeedCooldownUntil] = useState(0);
  const [feedCooldownSeconds, setFeedCooldownSeconds] = useState(0);
  const [feedPending, setFeedPending] = useState(false);

  useEffect(() => {
    if (!feedCooldownUntil) {
      setFeedCooldownSeconds(0);
      return;
    }

    const updateCountdown = () => {
      setFeedCooldownSeconds(Math.max(0, Math.ceil((feedCooldownUntil - Date.now()) / 1000)));
    };

    updateCountdown();

    const interval = window.setInterval(updateCountdown, 200);

    return () => window.clearInterval(interval);
  }, [feedCooldownUntil]);

  const readyToGrow = fish.filter((item) => canGrow(item)).length;

  const handleFeedFish = () => {
    if (!aquarium?.id || feedPending || Date.now() < feedCooldownUntil) {
      return;
    }

    setFeedPending(true);

    socket.timeout(5000).emit(
      'aquarium:feed',
      aquarium.id,
      (
        error: Error | null,
        result?: {
          ok: boolean;
          retryAfterMs?: number;
        },
      ) => {
        setFeedPending(false);

        if (error || !result) {
          console.warn('[Aquarium] Feeding request timed out');
          return;
        }

        if (result.ok) {
          setFeedCooldownUntil(Date.now() + 3000);
          return;
        }

        if (result.retryAfterMs) {
          setFeedCooldownUntil(Date.now() + result.retryAfterMs);
        }

        console.warn('[Aquarium] Feeding rejected by server');
      },
    );
  };

  const handleUpdateFish = async (
    fishId: string,
    changes: { name: string } | { artist: string | null },
  ) => {
    await fishApi.update(fishId, changes);

    setFish((previous) =>
      previous.map((item) => (item.id === fishId ? { ...item, ...changes } : item)),
    );
  };

  // Failures go back to the panel that asked, so the person sees them there.
  const handleMoveToAlbum = async (fishId: string) => {
    await fishApi.moveToAlbum(fishId);

    setFish((current) => current.filter((item) => item.id !== fishId));
    setSelectedFishId(null);
  };

  const handleMoveFish = async (fishId: string, destinationAquariumId: string) => {
    if (!aquarium) {
      throw new Error('No aquarium selected.');
    }

    if (destinationAquariumId === aquarium.id) {
      return;
    }

    // Persist the move in PostgreSQL first.
    await fishApi.update(fishId, {
      aquariumId: destinationAquariumId,
    });

    // Only update the UI after the API succeeds.
    setFish((previous) => previous.filter((fish) => fish.id !== fishId));

    // Close the profile for the moved fish.
    setSelectedFishId(null);
  };

  const handleOpenFishList = () => {
    setSelectedFishId(null);
    setFishCollectionOpen(true);
  };

  const handleOpenFishProfile = (fishId: string) => {
    setSelectedFishId(fishId);
    setFishCollectionOpen(true);
  };

  const handleCloseFishPanel = () => {
    setFishCollectionOpen(false);
    setSelectedFishId(null);
  };

  const handleRenameAquarium = async (name: string) => {
    if (!aquarium) {
      throw new Error('No aquarium selected.');
    }

    const trimmedName = name.trim();

    if (!trimmedName) {
      throw new Error('Aquarium name cannot be empty.');
    }

    const updated = await aquariumApi.update(aquarium.id, trimmedName);

    setRenamedAquarium({
      id: updated.id,
      name: updated.name,
    });
  };

  const handleSetGuests = async (open: boolean) => {
    if (!aquarium) {
      throw new Error('No aquarium selected.');
    }

    await aquariumApi.setGuests(aquarium.id, open);
    await refreshAquariums();
  };

  const handleAmbience = (changes: AquariumAmbience) => {
    if (!aquarium) return;
    setError(null);
    changeAmbience(aquarium.id, changes).catch(() => {
      setError("Couldn't save that. Check your connection and try again.");
    });
  };
  const handleEvening = (eveningMode: boolean) => handleAmbience({ eveningMode });
  const handleTvSound = (tvSound: boolean) => handleAmbience({ tvSound });

  useEffect(() => {
    if (!aquarium?.id) return;

    const handleFeed = (event: { aquariumId: string; eventId: string }) => {
      if (event.aquariumId !== aquarium.id) return;

      setFeedSequence((current) => current + 1);
    };

    socket.on('aquarium:feed', handleFeed);

    return () => {
      socket.off('aquarium:feed', handleFeed);
    };
  }, [aquarium?.id]);

  useEffect(() => {
    if (!aquarium?.id || !appearanceOpen) return;

    const join = () => {
      socket.emit('aquarium:join', aquarium.id, (result: { ok: boolean }) => {
        if (!result.ok) {
          console.warn('[Aquarium] Socket join rejected');
        }
      });
    };

    socket.on('connect', join);

    if (!socket.connected) {
      socket.connect();
    } else {
      join();
    }

    return () => {
      socket.off('connect', join);
    };
  }, [aquarium?.id, appearanceOpen]);

  async function handleEndBroadcast() {
    if (endingBroadcast) return;
    setEndingBroadcast(true);
    try {
      await handleSettingsEndBroadcast();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to pause TV broadcast.');
    } finally {
      setEndingBroadcast(false);
    }
  }

  async function handleShowOnTv() {
    // That TV is off or was closed. Its page tells how to connect again.
    if (broadcastStatus === 'disconnected') {
      navigate('/tv/manage');
      return;
    }
    try {
      await handleSettingsStartBroadcast();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not show it on the TV.');
    }
  }

  async function handleSettingsStartBroadcast() {
    if (!aquarium?.id) throw new Error('No aquarium selected.');
    const id = aquarium.id;
    const { sessions } = await tvPairingApi.sessions();
    const assigned = sessions.filter((session) => session.aquariumId === id);

    if (assigned.length > 1) {
      throw new Error('Multiple TVs are assigned to this aquarium. Choose a TV before resuming.');
    }

    if (assigned.length === 1) {
      // Resume even if the TV is currently offline; it will reconnect
      // using its existing display token and read the persisted state.
      await tvPairingApi.resume(assigned[0].id);
      setBroadcastStatus(assigned[0].isOnline ? 'live' : 'disconnected');
      return;
    }

    const available = sessions.filter((session) => session.isOnline);
    if (available.length !== 1) {
      // Connect a TV, or choose between several, on the TV page.
      navigate('/tv/manage');
      return;
    }

    await tvPairingApi.switchAquarium(available[0].id, id);
    await tvPairingApi.resume(available[0].id);
    setBroadcastStatus('live');
  }

  async function handleSettingsEndBroadcast() {
    if (!aquarium?.id) throw new Error('No aquarium selected.');
    const id = aquarium.id;
    const { sessions } = await tvPairingApi.sessions();
    const assigned = sessions.filter((session) => session.aquariumId === id);

    if (assigned.length === 0) {
      setBroadcastStatus('offline');
      return;
    }
    if (assigned.length > 1) {
      throw new Error('Multiple TVs are assigned to this aquarium. Choose a TV before pausing.');
    }

    // Pausing keeps the TV token valid; revoking would force QR pairing again.
    await tvPairingApi.pause(assigned[0].id);
    setBroadcastStatus('paused');
  }

  const handleReleaseAllFish = async () => {
    if (!aquarium?.id) {
      throw new Error('No aquarium selected.');
    }

    const id = aquarium.id;

    await aquariumApi.releaseAllFish(id);

    if (activeAquariumId.current === id) {
      setFish([]);
      setSelectedFishId(null);
      setFishCollectionOpen(false);
    }
  };

  const handleDeleteAquarium = async () => {
    if (!aquarium?.id) {
      throw new Error('No aquarium selected.');
    }

    const id = aquarium.id;

    // Recheck immediately before requesting deletion.
    const { sessions } = await tvPairingApi.sessions();

    if (sessions.some((session) => session.aquariumId === id)) {
      setBroadcastStatus('offline');
      throw new Error(
        'Disconnect the paired TV before deleting this aquarium. Pausing does not revoke its session.',
      );
    }

    await aquariumApi.deletePermanently(id);

    setSettingsOpen(false);
    navigate('/aquariums', { replace: true });
  };

  if (notFound) return <ErrorPage notFound />;

  return (
    <div className="aquarium-page">
      {isMobile ? (
        appearanceOpen ? (
          // The aquarium stays in view above the panel, so every change is seen at once.
          <div className="aquarium-page__decorating">
            <ThreeAquariumView
              embedded
              movement={movement}
              createdFish={fish}
              appearance={appearance}
              feedSequence={feedSequence}
              decorationEditing
              onDecorationMove={handleDecorationMove}
              selectedDecorationId={selectedDecorationId}
              onDecorationSelect={setSelectedDecorationId}
              showDebugStats={false}
            />
            {loading && <SceneSkeleton inside />}
          </div>
        ) : mobileViewerOpen ? (
          <MobileAquariumViewer
            loading={loading}
            fish={fish}
            appearance={appearance}
            feedSequence={feedSequence}
            onTv={broadcastStatus === 'live'}
            viewRef={viewRef}
            onTouch={sendTouch}
            movement={movement}
            evening={evening}
            onWaterSound={waterSound.play}
            sound={ownSound}
            onSound={setOwnSound}
            onClose={() => setMobileViewerOpen(false)}
          />
        ) : aquariumId ? (
          <AquariumRemote
            loading={loading}
            name={aquariumName}
            picture={
              aquarium && {
                appearance,
                themeId: aquarium.themeId,
                fish: aquarium.fish.filter((item) => fish.some((live) => live.id === item.id)),
              }
            }
            fish={fish}
            readyToGrow={readyToGrow}
            onBack={() => navigate('/aquariums')}
            onFeed={handleFeedFish}
            onAddFish={() => {
              if (!aquarium?.id) return;

              navigate(`/fish/create?aquariumId=${encodeURIComponent(aquarium.id)}`);
            }}
            onViewFish={handleOpenFishList}
            onWatch={() => setMobileViewerOpen(true)}
            onSettings={() => setSettingsOpen(true)}
            feedCooldownSeconds={feedCooldownSeconds}
            feedPending={feedPending}
            onEndBroadcast={handleEndBroadcast}
            endingBroadcast={endingBroadcast}
            isBroadcasting={broadcastStatus === 'live'}
            onShowOnTv={
              ['offline', 'paused', 'disconnected'].includes(broadcastStatus)
                ? () => void handleShowOnTv()
                : null
            }
            onDecorate={() => setAppearanceOpen(true)}
            guestsAllowed={Boolean(aquarium?.guestCode)}
            evening={evening ?? false}
            onEvening={handleEvening}
            tvSound={aquarium?.tvSound ?? true}
            onTvSound={handleTvSound}
          />
        ) : null
      ) : (
        <>
          <AquariumHUD
            loading={loading}
            decorating={appearanceOpen}
            name={aquariumName}
            fishCount={fish.length}
            readyToGrow={readyToGrow}
            feedCooldownSeconds={feedCooldownSeconds}
            feedPending={feedPending}
            onBack={() => navigate('/aquariums')}
            onAddFish={() => {
              if (!aquarium?.id) return;

              navigate(`/fish/create?aquariumId=${encodeURIComponent(aquarium.id)}`);
            }}
            onViewFish={handleOpenFishList}
            onFeed={handleFeedFish}
            onSettings={() => setSettingsOpen(true)}
            onDecorate={() => setAppearanceOpen(true)}
            evening={evening ?? false}
            onEvening={handleEvening}
            sound={ownSound}
            onSound={setOwnSound}
          />

          <ThreeAquariumView
            ref={viewRef}
            onTouch={sendTouch}
            movement={movement}
            createdFish={fish}
            appearance={appearance}
            // Colors are chosen by daylight.
            evening={appearanceOpen ? false : evening}
            onSound={waterSound.play}
            decorationEditing={appearanceOpen}
            onDecorationMove={handleDecorationMove}
            onFishSelect={(selectedFish) => {
              handleOpenFishProfile(selectedFish.id);
            }}
            feedSequence={feedSequence}
            selectedDecorationId={selectedDecorationId}
            onDecorationSelect={setSelectedDecorationId}
          />

          {loading && <SceneSkeleton />}
        </>
      )}

      {!loading &&
        aquarium &&
        fish.length === 0 &&
        !isMobile &&
        !appearanceOpen &&
        !settingsOpen &&
        !mobileViewerOpen && (
          <section className="finny-first-fish" aria-labelledby="finny-first-fish-title">
            <div className="finny-first-fish__copy">
              <h2 id="finny-first-fish-title">Nobody lives here yet</h2>
              <p>Make a fish and watch it swim.</p>
            </div>
            <Button
              onClick={() => navigate(`/fish/create?aquariumId=${encodeURIComponent(aquarium.id)}`)}
            >
              Make a fish
            </Button>
          </section>
        )}

      {celebrationShown && celebrationReady && (
        <div
          className="finny-first-fish-celebration"
          role="dialog"
          aria-labelledby="finny-celebration-title"
        >
          <section className="finny-first-fish-celebration__card">
            <h2 id="finny-celebration-title">Your first fish is swimming!</h2>
            <p>It is still a baby. Feed it every day and it will grow.</p>
            <div className="finny-first-fish-celebration__actions">
              <Button onClick={dismissFirstFishCelebration}>Keep watching</Button>
              <Button
                variant="secondary"
                onClick={() => {
                  dismissFirstFishCelebration();
                  setMobileViewerOpen(false);
                  setAppearanceOpen(true);
                }}
              >
                Decorate
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  dismissFirstFishCelebration();
                  if (aquariumId)
                    navigate(`/fish/create?aquariumId=${encodeURIComponent(aquariumId)}`);
                }}
              >
                Add a friend
              </Button>
            </div>
          </section>
        </div>
      )}

      <AquariumAppearanceEditor
        themes={availableThemes}
        open={appearanceOpen}
        value={appearance}
        onChange={(next) => {
          setAppearance(next);
          setAppearanceSaveError(null);
        }}
        onClose={() => {
          stopAppearancePreview();
          setAppearanceOpen(false);
        }}
        onSave={() => void handleSaveAppearance()}
        saving={appearanceSaving}
        saveError={appearanceSaveError}
        compact={isMobile}
        selectedDecorationId={selectedDecorationId}
        onDecorationSelect={setSelectedDecorationId}
        packs={
          packs.open
            ? {
                ...packs,
                saved: savedAppearance,
                onSeePack: (pack) => {
                  if (aquarium) keepTrial({ aquariumId: aquarium.id, look: appearance });
                  setShownPackId(pack.id);
                },
              }
            : undefined
        }
      />

      {shownPack && aquarium && (
        <PackWindow
          pack={shownPack}
          returnTo={`/aquariums/${encodeURIComponent(aquarium.id)}?decorate=1&pack=${shownPack.id}`}
          cameBack={searchParams.has('pack') ? readPackReturn(searchParams) : null}
          onGot={packs.refresh}
          onClose={() => {
            setShownPackId(null);
            setSearchParams(withoutPackReturn(searchParams), { replace: true });
          }}
        />
      )}

      {(error || fishError || aquariumError) && (
        <div className="aquarium-page__status aquarium-page__status--error" role="alert">
          {error || fishError || aquariumError}
        </div>
      )}

      <AquariumSettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        name={aquariumName}
        fishCount={fish.length}
        onRename={handleRenameAquarium}
        broadcastStatus={broadcastStatus}
        onReleaseAll={handleReleaseAllFish}
        onDelete={handleDeleteAquarium}
        onStartBroadcast={handleSettingsStartBroadcast}
        onEndBroadcast={handleSettingsEndBroadcast}
        guestCode={aquarium?.guestCode ?? null}
        onSetGuests={handleSetGuests}
        tvSound={aquarium?.tvSound ?? true}
        onTvSound={handleTvSound}
      />

      <FishPanel
        open={fishCollectionOpen}
        fish={fish}
        selectedFishId={selectedFishId}
        onSelectFish={setSelectedFishId}
        onClose={handleCloseFishPanel}
        onAddFish={() => {
          if (!aquarium?.id) return;

          handleCloseFishPanel();

          navigate(`/fish/create?aquariumId=${encodeURIComponent(aquarium.id)}`);
        }}
        onUpdate={handleUpdateFish}
        onMoveToAlbum={handleMoveToAlbum}
        onMove={handleMoveFish}
        aquariums={aquariums}
        currentAquariumId={aquarium?.id ?? ''}
      />
    </div>
  );
}
