import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../features/aquarium-customization/types';
import { guestApi, isClosedToGuests } from '../lib/guest-api';
import { mapAquariumFish } from '../lib/mapApiFish';
import { reportError } from '../lib/report-error';
import { useMovementLink } from './useMovementLink';
import { createGuestSocket } from '../lib/tv-socket';
import type { AquariumTouch, AquariumViewHandle } from '../types/aquarium-touch';
import type { CreatedFish } from '../types/fish';

type GuestView = {
  id: string;
  name: string;
  isOwner: boolean;
  eveningMode: boolean;
  appearance: AquariumCustomization;
  fish: CreatedFish[];
};

/** The aquarium behind a guest code, kept up to date while the page is open. */
export function useGuestAquarium(code: string) {
  const [aquarium, setAquarium] = useState<GuestView | null>(null);
  const [closed, setClosed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [feedSequence, setFeedSequence] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const viewRef = useRef<AquariumViewHandle>(null);
  const socketRef = useRef<Socket | null>(null);
  const [movementSocket, setMovementSocket] = useState<Socket | null>(null);

  useEffect(() => {
    let active = true;
    let latest = 0;
    setAquarium(null);
    setClosed(false);
    setFailed(false);

    const socket = createGuestSocket(code);
    socketRef.current = socket;
    setMovementSocket(socket);

    const close = () => {
      if (!active) return;
      setClosed(true);
      socket.disconnect();
    };

    async function load() {
      const request = ++latest;
      const current = () => active && request === latest;
      try {
        const { fish, appearance, ...rest } = await guestApi.aquarium(code);
        const mapped = await mapAquariumFish(fish, (id) => guestApi.texture(code, id));
        if (!current()) return;
        setAquarium({
          ...rest,
          appearance: { ...DEFAULT_AQUARIUM_CUSTOMIZATION, ...appearance },
          fish: mapped,
        });
        setFailed(false);
      } catch (error) {
        if (!current()) return;
        if (isClosedToGuests(error)) {
          close();
          return;
        }
        reportError(error);
        setFailed(true);
      }
    }

    socket.on('connect', () => {
      socket.emit('guest:join', (result: { ok: boolean }) => {
        // Catch up on what changed before or between connections. When the join
        // was refused, this also finds out whether guests are still allowed.
        if (active) void load();
        if (!result.ok) console.warn('[Guest] Live updates are not available');
      });
    });
    socket.on('connect_error', (error) => {
      if (error.message === 'Guests are not allowed') close();
    });
    socket.on('guest:closed', close);
    socket.on('aquarium:changed', () => void load());
    socket.on('aquarium:feed', () => setFeedSequence((value) => value + 1));
    socket.on('aquarium:touch', (event: { touch: AquariumTouch }) =>
      viewRef.current?.touch(event.touch),
    );

    void load();
    socket.connect();

    // Phones cut the connection of a page in the background.
    const reconnect = () => {
      if (document.visibilityState === 'visible' && !socket.connected && !socket.active) {
        socket.connect();
      }
    };
    document.addEventListener('visibilitychange', reconnect);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', reconnect);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [code, attempt]);

  const aquariumId = aquarium?.id;
  const movement = useMovementLink(movementSocket, aquariumId);
  const sendTouch = useCallback(
    (touch: AquariumTouch) => {
      // Volatile: touches made while offline must not all arrive at once later.
      if (aquariumId) socketRef.current?.volatile.emit('aquarium:touch', { aquariumId, touch });
    },
    [aquariumId],
  );

  return {
    aquarium,
    closed,
    failed: failed && !aquarium,
    retry: () => setAttempt((value) => value + 1),
    feedSequence,
    viewRef,
    sendTouch,
    movement,
  };
}
