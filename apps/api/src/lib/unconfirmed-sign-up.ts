import { prisma } from '@aquarium/database';

/**
 * Forget a sign-up with this email that was never confirmed. Whoever typed it
 * may not own the address, so their password must not open this person's account.
 * Such an account cannot sign in, so there is nothing in it to lose.
 */
export async function removeUnconfirmedSignUp(email: string) {
  await prisma.user.deleteMany({
    where: {
      email: email.toLowerCase(),
      emailVerified: false,
      aquariums: { none: {} },
      fish: { none: {} },
    },
  });
}
