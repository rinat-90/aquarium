import { useCallback, useEffect, useRef } from 'react';

import type { AquariumTouch, AquariumViewHandle } from '../types/aquarium-touch';
import { socket } from '../lib/socket';

/** Shares touches on this screen with the TV, and shows touches made on other screens. */
export function useAquariumTouch(aquariumId?: string) {
  const viewRef = useRef<AquariumViewHandle>(null);

  useEffect(() => {
    if (!aquariumId) return;

    const show = (event: { aquariumId: string; touch: AquariumTouch }) => {
      if (event.aquariumId === aquariumId) viewRef.current?.touch(event.touch);
    };

    socket.on('aquarium:touch', show);
    return () => {
      socket.off('aquarium:touch', show);
    };
  }, [aquariumId]);

  const sendTouch = useCallback(
    (touch: AquariumTouch) => {
      // Volatile: touches made while offline must not all arrive at once later.
      if (aquariumId) socket.volatile.emit('aquarium:touch', { aquariumId, touch });
    },
    [aquariumId],
  );

  return { viewRef, sendTouch };
}
