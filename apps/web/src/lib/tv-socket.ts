import { io, type Socket } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

/** Guests connect like a TV: with a code of their own instead of a sign-in. */
export const createGuestSocket = (guestCode: string) => createCodeSocket({ guestCode });

export const createTvSocket = (displayToken: string) => createCodeSocket({ displayToken });

function createCodeSocket(auth: Record<string, string>): Socket {
  return io(API_URL, {
    autoConnect: false,
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 20000,
    auth,
  });
}
