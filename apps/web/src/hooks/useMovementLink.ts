import { useMemo } from 'react';
import type { Socket } from 'socket.io-client';

import { createMovementLink, type MovementLink } from '../lib/shared-movement';

/** For ThreeAquariumView, which starts and stops it. */
export function useMovementLink(
  socket: Socket | null,
  aquariumId?: string | null,
): MovementLink | undefined {
  return useMemo(
    () => (socket && aquariumId ? createMovementLink(socket, aquariumId) : undefined),
    [socket, aquariumId],
  );
}
