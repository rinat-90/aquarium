import { randomBytes } from 'node:crypto';
import { prisma } from '@aquarium/database';

const GUEST_CODE_PATTERN = /^[A-Za-z0-9_-]{16}$/;

/** Short, so the QR code on the TV has large squares, but far too long to guess. */
export const newGuestCode = () => randomBytes(12).toString('base64url');

/** The one aquarium a guest code opens, or null when the owner has not let guests in. */
export async function findGuestAquarium(code: unknown) {
  if (typeof code !== 'string' || !GUEST_CODE_PATTERN.test(code)) return null;
  return prisma.aquarium.findUnique({
    where: { guestCode: code, owner: { blockedAt: null } },
    select: {
      id: true,
      name: true,
      ownerId: true,
      appearance: true,
      guestCode: true,
      eveningMode: true,
    },
  });
}
