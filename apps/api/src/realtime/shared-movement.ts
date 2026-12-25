import type { Socket } from 'socket.io';

/**
 * Screens that show the same aquarium must show the same movement. One of them
 * moves the fish and the others follow it. The server only chooses that screen and
 * passes on what it says. Nothing is stored, and a screen that is alone sends nothing.
 */
export type MovementRole = 'alone' | 'lead' | 'follow';

type Screen = {
  socket: Socket;
  aspect: number;
  /** Guests see the movement but never decide it for others. */
  canLead: boolean;
  role: MovementRole | null;
  /** It said nothing while it was leading, so others go first until then. */
  passedOverUntil: number;
};

type Group = {
  screens: Map<string, Screen>;
  leaderId: string | null;
  timer: ReturnType<typeof setTimeout> | undefined;
};

/** A leading screen speaks four times a second. After this silence another one leads. */
const SILENCE_MS = 1_500;
const PASSED_OVER_MS = 10_000;

/** Fish of a narrow phone would race across a TV, so a wide screen leads. */
const WIDE_ENOUGH = 1.5;
const widthOf = ({ aspect }: Screen) => Math.min(aspect, WIDE_ENOUGH);

export function createSharedMovement(roomOf: (aquariumId: string) => string) {
  const groups = new Map<string, Group>();

  const tellRole = (screen: Screen, aquariumId: string, role: MovementRole) => {
    if (screen.role === role) return;
    screen.role = role;
    screen.socket.emit('aquarium:movement-role', { aquariumId, role });
  };

  /** The widest screen. Among equal ones the leader stays, then the first to come. */
  const findBest = ({ screens, leaderId }: Group): string | null => {
    const now = Date.now();
    let best: Screen | undefined;
    for (const screen of screens.values()) {
      if (!screen.canLead || screen.passedOverUntil > now) continue;
      const wider = best ? widthOf(screen) - widthOf(best) : 1;
      if (wider > 0 || (wider === 0 && screen.socket.id === leaderId)) best = screen;
    }
    return best?.socket.id ?? null;
  };

  const listen = (aquariumId: string, group: Group) => {
    clearTimeout(group.timer);
    group.timer = undefined;
    if (group.screens.size < 2) return;
    const leader = group.leaderId ? group.screens.get(group.leaderId) : undefined;
    group.timer = setTimeout(
      () => {
        if (leader) {
          leader.passedOverUntil = Date.now() + PASSED_OVER_MS;
          group.leaderId = null;
        }
        arrange(aquariumId, group);
      },
      leader ? SILENCE_MS : PASSED_OVER_MS,
    );
    group.timer.unref();
  };

  /** A paused or switched TV has left the room without a word. */
  const dropGone = (aquariumId: string, group: Group) => {
    for (const [id, { socket }] of group.screens) {
      if (!socket.connected || !socket.rooms.has(roomOf(aquariumId))) group.screens.delete(id);
    }
  };

  /** Makes sure that somebody leads, and that everybody knows. */
  const arrange = (aquariumId: string, group: Group) => {
    dropGone(aquariumId, group);
    if (group.leaderId && !group.screens.has(group.leaderId)) group.leaderId = null;
    group.leaderId ??= findBest(group);

    const isShared = group.screens.size > 1 && group.leaderId !== null;
    for (const [id, screen] of group.screens) {
      const role = !isShared ? 'alone' : id === group.leaderId ? 'lead' : 'follow';
      tellRole(screen, aquariumId, role);
    }
    listen(aquariumId, group);
    if (group.screens.size === 0) groups.delete(aquariumId);
  };

  const unwatch = (socket: Socket, aquariumId: string) => {
    const group = groups.get(aquariumId);
    if (group?.screens.delete(socket.id)) arrange(aquariumId, group);
  };

  return {
    /** A screen shows this aquarium now, or shows it in another shape. */
    watch(socket: Socket, aquariumId: string, aspect: number): boolean {
      if (!socket.rooms.has(roomOf(aquariumId))) return false;
      let group = groups.get(aquariumId);
      if (!group) {
        group = { screens: new Map(), leaderId: null, timer: undefined };
        groups.set(aquariumId, group);
      }
      const known = group.screens.get(socket.id);
      if (known) {
        known.aspect = aspect;
        known.passedOverUntil = 0;
        // It asks because it does not know.
        known.role = null;
      } else {
        group.screens.set(socket.id, {
          socket,
          aspect,
          canLead: !socket.data.guestAquariumId,
          role: null,
          passedOverUntil: 0,
        });
      }
      arrange(aquariumId, group);
      return true;
    },

    unwatch,

    leave(socket: Socket) {
      for (const aquariumId of [...groups.keys()]) unwatch(socket, aquariumId);
    },

    /** Passes on what the leading screen says. */
    pass(socket: Socket, aquariumId: string, movement: unknown) {
      const group = groups.get(aquariumId);
      if (!group || group.leaderId !== socket.id) return;
      dropGone(aquariumId, group);
      for (const [id, screen] of group.screens) {
        // Volatile: old movement is worth nothing on a slow connection.
        if (id !== socket.id) {
          screen.socket.volatile.emit('aquarium:movement', { aquariumId, movement });
        }
      }
      // A wider screen takes over only now that it knows where everything is.
      group.leaderId = findBest(group) ?? socket.id;
      arrange(aquariumId, group);
    },
  };
}
