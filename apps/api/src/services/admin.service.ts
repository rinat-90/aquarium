import { prisma } from '@aquarium/database';
import { isRefundable } from './pack-payment.service.js';

/** How many rows a list in the admin area shows at once. */
const PAGE = 50;

const person = { id: true, name: true, email: true } as const;

/** Everything a picture of a fish needs, and where it is. */
const fishFields = {
  id: true,
  name: true,
  species: true,
  bodyColor: true,
  finColor: true,
  paintKey: true,
  headDirection: true,
  size: true,
  fromGuest: true,
  artist: true,
  meals: true,
  lastMealAt: true,
  shareCode: true,
  createdAt: true,
} as const;

const familyFields = {
  ...person,
  emailVerified: true,
  blockedAt: true,
  createdAt: true,
  _count: { select: { aquariums: true, fish: true } },
  aquariums: {
    where: { lastUsedAt: { not: null } },
    orderBy: { lastUsedAt: 'desc' },
    take: 1,
    select: { lastUsedAt: true },
  },
} as const;

type FamilyRow = {
  _count: { aquariums: number; fish: number };
  aquariums: { lastUsedAt: Date | null }[];
};

const toFamily = <Row extends FamilyRow>({ _count, aquariums, ...family }: Row) => ({
  ...family,
  aquariumCount: _count.aquariums,
  fishCount: _count.fish,
  lastUsedAt: aquariums[0]?.lastUsedAt ?? null,
});

/** The newest accounts first. The search looks in names and email addresses. */
export async function listFamilies(search: string, skip: number) {
  // The database takes these signs for wildcards.
  const literally = search.replace(/[\\%_]/g, '\\$&');
  const contains = { contains: literally, mode: 'insensitive' } as const;
  const where = search ? { OR: [{ name: contains }, { email: contains }] } : {};
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: familyFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: PAGE,
    }),
  ]);
  return { total, items: rows.map(toFamily) };
}

const purchaseFields = {
  id: true,
  packId: true,
  packName: true,
  amount: true,
  createdAt: true,
  refundedAt: true,
  user: { select: person },
} as const;

type PurchaseRow = { createdAt: Date; refundedAt: Date | null };

const toPurchase = <Row extends PurchaseRow>(purchase: Row) => ({
  ...purchase,
  canRefund: !purchase.refundedAt && isRefundable(purchase),
});

/** One account. Its fish are left out on purpose: they are asked for separately. */
export async function findFamily(id: string) {
  const row = await prisma.user.findUnique({
    where: { id },
    select: {
      ...familyFields,
      accounts: { select: { providerId: true } },
      purchases: { select: purchaseFields, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!row) return null;
  const { accounts, purchases, ...family } = row;
  return {
    ...toFamily(family),
    signsInWith: [...new Set(accounts.map((account) => account.providerId))].sort(),
    purchases: purchases.map(toPurchase),
  };
}

export async function listFamilyFish(ownerId: string) {
  const fish = await prisma.fish.findMany({
    where: { ownerId },
    select: { ...fishFields, aquarium: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return fish.map(({ aquarium, ...item }) => ({ ...item, aquariumName: aquarium?.name ?? null }));
}

/** The fish that anyone with a link can see, the newest first. */
export async function listSharedFish(skip: number) {
  const where = { shareCode: { not: null } };
  const [total, items] = await Promise.all([
    prisma.fish.count({ where }),
    prisma.fish.findMany({
      where,
      select: { ...fishFields, owner: { select: { ...person, blockedAt: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: PAGE,
    }),
  ]);
  return { total, items };
}

export async function listPurchases(skip: number) {
  const [total, rows] = await Promise.all([
    prisma.packPurchase.count(),
    prisma.packPurchase.findMany({
      select: purchaseFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: PAGE,
    }),
  ]);
  return { total, items: rows.map(toPurchase) };
}
