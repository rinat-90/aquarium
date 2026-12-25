import type { Socket } from 'socket.io-client';
import type { AquariumMovement } from '@aquarium/aquarium-engine';
import type { SceneryMovement } from '../components/Aquarium3D/environment/createAquariumEnvironment';

/** Everything that moves in an aquarium, as one screen shows it now. */
export type SharedMovement = {
  /** The clock of the light, the waves and the plants, in seconds. */
  time: number;
  aquarium: AquariumMovement;
  scenery: SceneryMovement;
};

type Role = 'alone' | 'lead' | 'follow';

/** Between two messages the other screens go on by themselves. */
const NEWS_EVERY_MS = 250;
const ASK_AGAIN_MS = 2_000;

export type MovementLink = ReturnType<typeof createMovementLink>;

/**
 * Connects this screen with the others that show the same aquarium. The server says
 * which of them moves the fish. Without a connection every screen does it for itself.
 */
export function createMovementLink(socket: Socket, aquariumId: string) {
  let watching = false;
  let aspect = 1;
  let role: Role = 'alone';
  let news: SharedMovement | null = null;
  let toldAt = -Infinity;
  let askAgain: ReturnType<typeof setTimeout> | undefined;
  /** Counts the questions, so that only the answer to the last one matters. */
  let question = 0;

  const forget = () => {
    clearTimeout(askAgain);
    question += 1;
    role = 'alone';
    news = null;
  };

  const ask = () => {
    clearTimeout(askAgain);
    // Nobody looks at a page in the background, and it does not move either.
    if (!watching || !socket.connected || document.visibilityState === 'hidden') return;
    const asked = ++question;
    socket.emit('aquarium:watch', { aquariumId, aspect }, (result?: { ok: boolean }) => {
      if (result?.ok || asked !== question) return;
      // The page is still joining the aquarium.
      askAgain = setTimeout(ask, ASK_AGAIN_MS);
    });
  };

  const onRole = (event: { aquariumId: string; role: Role }) => {
    if (event.aquariumId !== aquariumId) return;
    role = event.role;
    if (role !== 'follow') news = null;
  };
  const onNews = (event: { aquariumId: string; movement: SharedMovement }) => {
    if (event.aquariumId === aquariumId && role === 'follow') news = event.movement;
  };
  const onVisibility = () => {
    if (document.visibilityState !== 'hidden') {
      ask();
      return;
    }
    forget();
    if (socket.connected) socket.emit('aquarium:unwatch', aquariumId);
  };

  return {
    /** Call it with every frame. Only the first one and a new shape are sent. */
    watch(nextAspect: number) {
      const isNew = Math.abs(nextAspect - aspect) > 0.01;
      aspect = nextAspect;
      if (watching) {
        if (isNew) ask();
        return;
      }
      watching = true;
      socket.on('connect', ask);
      socket.on('disconnect', forget);
      socket.on('aquarium:movement-role', onRole);
      socket.on('aquarium:movement', onNews);
      document.addEventListener('visibilitychange', onVisibility);
      ask();
    },

    stop() {
      if (!watching) return;
      watching = false;
      forget();
      socket.off('connect', ask);
      socket.off('disconnect', forget);
      socket.off('aquarium:movement-role', onRole);
      socket.off('aquarium:movement', onNews);
      document.removeEventListener('visibilitychange', onVisibility);
      if (socket.connected) socket.emit('aquarium:unwatch', aquariumId);
    },

    follows: () => role === 'follow',

    /** What another screen said since the last call. */
    takeNews(): SharedMovement | null {
      const taken = news;
      news = null;
      return taken;
    },

    /** Tells the others, when there are any and it is time to. */
    tell(describe: () => SharedMovement, now = performance.now()) {
      if (role !== 'lead' || now - toldAt < NEWS_EVERY_MS) return;
      toldAt = now;
      socket.volatile.emit('aquarium:movement', { aquariumId, movement: describe() });
    },
  };
}
