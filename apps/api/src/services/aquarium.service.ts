import { prisma } from '@aquarium/database';

/**
 * What a new account's aquarium looks like: the Sunken Ship theme, which visitors
 * already saw on the landing page. The same settings as in the web's themeRegistry.
 */
export const FIRST_AQUARIUM_APPEARANCE = {
  themeId: 'sunken-ship',
  background: 'ocean',
  substrate: 'sand',
  decorations: [],
  decorationInstances: [],
  lighting: 'sunny',
  bubbles: 'some',
};

export async function ensureDefaultAquarium(ownerId: string) {
  // Almost every call finds the default already there. Check with a plain read
  // first: the row lock below is a disk write, and the list waits for it.
  const current = await prisma.aquarium.findFirst({ where: { ownerId, isDefault: true } });
  if (current) return current;

  return prisma.$transaction(async (tx) => {
    // Serialize aquarium initialization for this user.
    // The user row acts as a per-user database lock.
    const users = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM "User"
      WHERE id = ${ownerId}
      FOR UPDATE
    `;

    if (users.length === 0) {
      throw new Error('User not found');
    }

    // Prefer the existing default aquarium.
    const defaultAquarium = await tx.aquarium.findFirst({
      where: {
        ownerId,
        isDefault: true,
      },
    });

    if (defaultAquarium) {
      return defaultAquarium;
    }

    // Reuse an existing aquarium rather than creating another.
    const existingAquarium = await tx.aquarium.findFirst({
      where: {
        ownerId,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    if (existingAquarium) {
      return tx.aquarium.update({
        where: {
          id: existingAquarium.id,
        },
        data: {
          isDefault: true,
        },
      });
    }

    // First aquarium for a new user.
    return tx.aquarium.create({
      data: {
        name: 'My Aquarium',
        ownerId,
        appearance: FIRST_AQUARIUM_APPEARANCE,
        isDefault: true,
      },
    });
  });
}
