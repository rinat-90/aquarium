import { io, type Socket } from 'socket.io-client';
import { API_URL } from './api-url';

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
