import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';

const loadAquariumView = () => import('../../components/Aquarium3D/ThreeAquariumView');
const ThreeAquariumView = lazy(() =>
  loadAquariumView().then((module) => ({ default: module.ThreeAquariumView })),
);
import { useWaterSound } from '../../features/ambience/useWaterSound';
import { FishCaption } from './FishCaption';
import { useGrowthNews } from './useGrowthNews';
import { GuestInvitation } from './GuestInvitation';
import { TurnOnSound } from './TurnOnSound';
import { TvCover } from '../../components/skeletons/TvCover';
import './TvControls.css';
import { TvPairingScreen, type TvDisplayCredentials } from './TvPairingScreen';
import { tvPairingApi, TvApiError } from '../../lib/tv-pairing-api';
import type { Socket } from 'socket.io-client';
import { useMovementLink } from '../../hooks/useMovementLink';
import { useKeepScreenOn } from '../../hooks/useKeepScreenOn';
import { createTvSocket } from '../../lib/tv-socket';
import { loadFishTexture } from '../../lib/fishTextures';
import { reportError } from '../../lib/report-error';
import { toFishSpecies } from '../../config/fishSpecies';
import type { AquariumTouch, AquariumViewHandle } from '../../types/aquarium-touch';
import type { CreatedFish } from '../../types/fish';
import type { ApiFish } from '../../lib/aquarium-api';

import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../../features/aquarium-customization/types';

const STORAGE_KEY = 'aquarium-tv-display';
const MAX_TIMEOUT_MS = 2_147_483_647;

function restore(): TvDisplayCredentials | null {
  try {
    // Migrate an existing pairing from session storage once.
    const value = localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);

    if (value && !localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, value);
      sessionStorage.removeItem(STORAGE_KEY);
    }

    if (!value) {
      return null;
    }

    const parsed: unknown = JSON.parse(value);

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !('token' in parsed) ||
      !('aquariumId' in parsed) ||
      !('expiresAt' in parsed)
    ) {
      console.warn('[TV] Saved credentials have invalid structure');
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    const item = parsed as TvDisplayCredentials;

    if (
      typeof item.token !== 'string' ||
      typeof item.aquariumId !== 'string' ||
      typeof item.expiresAt !== 'string'
    ) {
      console.warn('[TV] Saved credentials have invalid fields');
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    const expiresAt = Date.parse(item.expiresAt);

    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      console.warn('[TV] Saved display credentials expired', {
        expiresAt: item.expiresAt,
        currentTime: new Date().toISOString(),
      });

      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    return item;
  } catch (err) {
    console.error('[TV] Failed to restore display credentials:', err);
    return null;
  }
}

async function mapDisplayFish(item: ApiFish, token: string): Promise<CreatedFish | null> {
  let texture: string | undefined;

  if (item.paintKey) {
    try {
      texture = await loadFishTexture(item.paintKey, () => tvPairingApi.texture(token, item.id));
    } catch (error) {
      console.error('[TV] Failed to load texture', {
        fishId: item.id,
        error,
      });
      reportError(error);

      if (item.species === 'drawn') {
        return null;
      }
    }
  }

  if (item.species === 'drawn') {
    if (!texture) return null;

    return {
      id: item.id,
      type: 'drawn',
      image: texture,
      size: item.size,
      meals: item.meals,
      lastMealAt: item.lastMealAt,
      name: item.name,
      createdAt: item.createdAt,
      headDirection: item.headDirection,
      fromGuest: item.fromGuest,
      artist: item.artist,
    };
  }

  return {
    id: item.id,
    type: '3d',
    model: toFishSpecies(item.species),
    bodyColor: item.bodyColor,
    finColor: item.finColor,
    paintImage: texture,
    size: item.size,
    meals: item.meals,
    lastMealAt: item.lastMealAt,
    name: item.name,
    createdAt: item.createdAt,
    artist: item.artist,
  };
}

/** Its code can load while somebody scans the code, or while its fish load. */
const loadAquariumEarly = () => {
  // If this fails, the aquarium loads after pairing, which reports what is wrong.
  loadAquariumView().catch(() => {});
};

export function TvAquariumPage() {
  const [credentials, setCredentials] = useState<TvDisplayCredentials | null>(restore);

  const [fish, setFish] = useState<CreatedFish[]>([]);
  // The aquarium those fish live in, once they are loaded. Later ones are new.
  const [loadedAquariumId, setLoadedAquariumId] = useState<string | null>(null);
  const [introduced, setIntroduced] = useState<CreatedFish | null>(null);
  const growthNews = useGrowthNews(fish, loadedAquariumId);
  const [appearance, setAppearance] = useState<AquariumCustomization>(
    DEFAULT_AQUARIUM_CUSTOMIZATION,
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  /** The aquarium is made, so it can be seen. */
  const [ready, setReady] = useState(false);
  if (loading && ready) setReady(false);
  const [paused, setPaused] = useState(false);
  useKeepScreenOn(!paused);
  const [guestCode, setGuestCode] = useState<string | null>(null);

  // Undefined until the aquarium is loaded.
  const [evening, setEvening] = useState<boolean>();
  const [tvSound, setTvSound] = useState(false);
  const sound = useWaterSound({
    on: tvSound && !paused && credentials !== null,
    appearance,
    evening: evening ?? false,
  });

  const [feedSequence, setFeedSequence] = useState(0);
  const viewRef = useRef<AquariumViewHandle>(null);
  const [liveSocket, setLiveSocket] = useState<Socket | null>(null);
  const movement = useMovementLink(liveSocket, loadedAquariumId);

  const enterFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch (err) {
      console.warn('[TV] Fullscreen unavailable:', err);
    }
  };

  const onPaired = useCallback((next: TvDisplayCredentials) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));

    setError(null);
    setPaused(false);
    setLoading(true);
    setCredentials(next);
  }, []);

  const isPaired = credentials !== null;
  useEffect(() => {
    if (isPaired) loadAquariumEarly();
  }, [isPaired]);

  useEffect(() => {
    if (!credentials) {
      return;
    }

    let active = true;
    let requestId = 0;
    let joinVersion = 0;
    let broadcastPaused = false;
    let previewVersion = 0;
    let previewActive = false;

    const { token, expiresAt } = credentials;
    let currentAquariumId = credentials.aquariumId;

    const socket = createTvSocket(token);
    setLiveSocket(socket);

    const reset = (reason: string) => {
      if (!active) return;

      console.error('[TV] DISPLAY RESET:', reason);

      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);

      setCredentials(null);
      setGuestCode(null);
      setFish([]);
      setLoadedAquariumId(null);
      setPaused(false);
      setError(null);
      setLoading(true);
    };

    function setBroadcastPaused(nextPaused: boolean) {
      broadcastPaused = nextPaused;
      if (nextPaused) joinVersion++;
      requestId++; // Invalidate fish/texture responses already in flight.
      previewActive = false;
      previewVersion++;
      setPaused(nextPaused);
      setFish([]);
      setLoadedAquariumId(null);
      setError(null);
      setLoading(!nextPaused);
      if (nextPaused) setFeedSequence(0);
    }

    async function reload() {
      if (broadcastPaused) return;
      const id = ++requestId;
      const requestedAquariumId = currentAquariumId;
      const startedPreviewVersion = previewVersion;

      try {
        const result = await tvPairingApi.fish(token);

        if (!active || broadcastPaused || id !== requestId) return;
        setGuestCode(result.guestCode ?? null);
        setEvening(result.eveningMode);
        setTvSound(result.tvSound);
        // Do not overwrite a more recent live preview with a stale fetch.
        if (!previewActive && startedPreviewVersion === previewVersion) {
          setAppearance({
            ...DEFAULT_AQUARIUM_CUSTOMIZATION,
            ...(result.appearance ?? {}),
          });
        }

        // The server is authoritative about which aquarium
        // belongs to this TV display session.
        if (result.aquariumId !== currentAquariumId) {
          currentAquariumId = result.aquariumId;

          setCredentials((current) => {
            if (!current || current.token !== token) return current;

            const updated = {
              ...current,
              aquariumId: result.aquariumId,
            };

            localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

            return updated;
          });
        }

        // Ignore responses from requests that started before
        // another aquarium switch.
        if (
          !active ||
          broadcastPaused ||
          id !== requestId ||
          (requestedAquariumId !== currentAquariumId && result.aquariumId !== currentAquariumId)
        ) {
          return;
        }

        const mapped = await Promise.all(result.fish.map((item) => mapDisplayFish(item, token)));

        // Another switch may have happened while textures loaded.
        if (
          !active ||
          broadcastPaused ||
          id !== requestId ||
          result.aquariumId !== currentAquariumId
        ) {
          return;
        }

        const mappedFish = mapped.filter((item): item is CreatedFish => item !== null);

        setFish(mappedFish);
        setLoadedAquariumId(currentAquariumId);
        setError(null);
      } catch (err) {
        if (!active || broadcastPaused || id !== requestId) return;

        const message = err instanceof Error ? err.message : 'Unable to load aquarium';

        console.error('[TV] Fish API failed:', message);

        if (err instanceof TvApiError && err.status === 409) {
          setBroadcastPaused(true);
          return;
        }

        if (err instanceof TvApiError && (err.status === 401 || err.status === 403)) {
          reset(`Display session rejected (${err.status})`);
          return;
        }

        reportError(err);
        setError(message);
      } finally {
        if (active && id === requestId) {
          setLoading(false);
        }
      }
    }

    const join = () => {
      if (!active) return;

      // Backend already knows the aquarium from the display token.
      // It expects only the acknowledgment callback.
      const version = ++joinVersion;
      socket.emit('tv:join', (result: { ok: boolean }) => {
        if (!active || version !== joinVersion) return;

        if (result.ok) {
          if (broadcastPaused) {
            setBroadcastPaused(false);
          }
          void reload();
        } else {
          console.warn('[TV] Socket join rejected, keeping display session');
        }
      });
    };

    const changed = (event: { aquariumId: string }) => {
      if (!active) return;

      if (!broadcastPaused && event.aquariumId === currentAquariumId) {
        previewActive = false;
        previewVersion++;
        void reload();
      }
    };

    const previewAppearance = (event: {
      aquariumId: string;
      appearance: AquariumCustomization;
    }) => {
      if (!active || broadcastPaused || event.aquariumId !== currentAquariumId) return;
      previewActive = true;
      previewVersion++;
      setAppearance({ ...DEFAULT_AQUARIUM_CUSTOMIZATION, ...event.appearance });
    };

    const handleFeed = (event: { aquariumId: string; eventId: string }) => {
      if (!active || broadcastPaused || event.aquariumId !== currentAquariumId) return;

      setFeedSequence((current) => current + 1);
    };

    socket.on('tv:broadcast-status', (event: { paused: boolean; aquariumId: string | null }) => {
      if (!active || typeof event?.paused !== 'boolean') return;
      if (event.paused) {
        setBroadcastPaused(true);
      } else {
        // Re-authorize room membership instead of joining directly.
        join();
      }
    });

    socket.on('aquarium:feed', handleFeed);
    socket.on('aquarium:touch', (event: { aquariumId: string; touch: AquariumTouch }) => {
      if (!active || broadcastPaused || event.aquariumId !== currentAquariumId) return;
      viewRef.current?.touch(event.touch);
    });

    socket.on('connect', join);
    socket.on('aquarium:changed', changed);
    socket.on('aquarium:appearance-preview', previewAppearance);

    socket.on('connect_error', (err: Error) => {
      if (!active) return;

      console.warn('[TV] Socket connection error:', err.message);

      // Keep the aquarium visible if live updates are unavailable.
    });

    socket.on('disconnect', (reason) => {
      if (!active) return;

      console.warn('[TV] Socket disconnected:', reason);

      // Do not reset credentials for temporary socket disconnects.
    });

    socket.on('tv:session-revoked', () => {
      reset('Display session revoked by server');
    });

    socket.on('tv:session-expired', () => {
      reset('Display session expired on server');
    });

    socket.on('tv:aquarium-switched', (event: { aquariumId: string }) => {
      if (!active || !event.aquariumId) return;

      currentAquariumId = event.aquariumId;
      previewActive = false;
      previewVersion++;

      setFish([]);
      setLoadedAquariumId(null);
      setGuestCode(null);
      setFeedSequence(0);
      setLoading(true);

      if (!broadcastPaused) {
        join();
      }
    });

    socket.connect();

    // Mobile browsers may suspend sockets while the PWA is backgrounded.
    // Resume the existing authenticated display socket when it becomes active.
    const reconnectIfNeeded = () => {
      if (active && navigator.onLine && !socket.connected && !socket.active) {
        socket.connect();
      }
    };
    const reconnectOnVisible = () => {
      if (document.visibilityState === 'visible') reconnectIfNeeded();
    };
    window.addEventListener('online', reconnectIfNeeded);
    document.addEventListener('visibilitychange', reconnectOnVisible);

    // The initial socket join authorizes loading. A paused session
    // receives tv:broadcast-status from the server.

    // Display sessions can last 30 days, but setTimeout supports
    // a maximum delay of approximately 24.8 days.
    // Reschedule until the actual expiration time.
    const expiresAtMs = Date.parse(expiresAt);

    let expirationTimer: ReturnType<typeof setTimeout> | undefined;

    const scheduleExpiration = () => {
      if (!active) return;

      const remainingMs = expiresAtMs - Date.now();

      if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
        reset('Display token expired');
        return;
      }

      const delay = Math.min(remainingMs, MAX_TIMEOUT_MS);

      expirationTimer = setTimeout(scheduleExpiration, delay);
    };

    scheduleExpiration();

    return () => {
      active = false;
      requestId++;

      if (expirationTimer !== undefined) {
        clearTimeout(expirationTimer);
      }

      window.removeEventListener('online', reconnectIfNeeded);
      document.removeEventListener('visibilitychange', reconnectOnVisible);
      socket.off('aquarium:changed', changed);
      socket.off('aquarium:appearance-preview', previewAppearance);
      socket.disconnect();
    };
  }, [credentials?.token, credentials?.expiresAt]);

  if (!credentials) {
    return <TvPairingScreen onPaired={onPaired} onCodeShown={loadAquariumEarly} />;
  }

  return (
    <main
      style={{
        position: 'fixed',
        // No `inset`: TV browsers can be several years old.
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        overflow: 'hidden',
        backgroundColor: '#0c222c',
      }}
    >
      {/* Made only when its fish and theme are known, or a TV would make two aquariums. */}
      {!paused && !loading && (
        <Suspense fallback={null}>
          <ThreeAquariumView
            ref={viewRef}
            movement={movement}
            createdFish={fish}
            aquariumId={loadedAquariumId}
            onIntroduction={setIntroduced}
            appearance={appearance}
            evening={evening}
            onSound={sound.play}
            feedSequence={feedSequence}
            interactive={false}
            tv
            onReady={() => setReady(true)}
            showDebugStats={false}
          />
        </Suspense>
      )}

      {!paused && <FishCaption fish={introduced} news={growthNews} />}

      {!paused && guestCode && <GuestInvitation code={guestCode} />}

      {paused && (
        <div
          role="status"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 16,
            background: '#0c222c',
            color: '#fff',
            textAlign: 'center',
            padding: 24,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 'clamp(28px, 5vw, 56px)' }}>Paused</h1>
          <p style={{ margin: 0, opacity: 0.8 }}>Resume it in the aquarium's settings.</p>
        </div>
      )}

      <div className="tv-controls">
        {sound.blocked && <TurnOnSound />}
        <button type="button" onClick={() => void enterFullscreen()}>
          Fullscreen
        </button>
      </div>

      {!paused && <TvCover visible={loading || !ready} text="Filling your aquarium…" />}

      {!paused && error && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            top: 20,
            left: 20,
            zIndex: 100,
            padding: 12,
            borderRadius: 8,
            background: 'rgba(7, 24, 32, 0.8)',
            color: '#fff',
          }}
        >
          {error}
        </div>
      )}
    </main>
  );
}
