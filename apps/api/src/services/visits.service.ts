import { prisma } from '@aquarium/database';

/** Where a visit began. The website decides which address is which. */
export const VISIT_SOURCES = ['home', 'shared', 'coloring', 'printed', 'guest', 'other'] as const;
/** How far it got. */
const VISIT_STEPS = ['visit', 'fish', 'account'] as const;

type VisitCount = `${(typeof VISIT_SOURCES)[number]}.${(typeof VISIT_STEPS)[number]}`;

/** Everything a browser may count. */
export const BROWSER_COUNTS = [
  ...VISIT_SOURCES.flatMap((source) => VISIT_STEPS.map((step): VisitCount => `${source}.${step}`)),
  'print',
] as const;

export type CountName = (typeof BROWSER_COUNTS)[number] | 'share';

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDay = (time: number) => new Date(Math.floor(time / DAY_MS) * DAY_MS);

/** Adds one to today's total. The total is all that is kept. */
export async function addOne(name: CountName, now = Date.now()) {
  const day = startOfDay(now);
  await prisma.dailyCount.upsert({
    where: { day_name: { day, name } },
    create: { day, name, count: 1 },
    update: { count: { increment: 1 } },
  });
}

/** The last days, today included, but none from before the counting began. */
export async function visitReport(days: number, now = Date.now()) {
  const first = await prisma.dailyCount.aggregate({ _min: { day: true } });
  const today = startOfDay(now);
  const start = new Date(
    Math.max(today.getTime() - (days - 1) * DAY_MS, first._min.day?.getTime() ?? today.getTime()),
  );

  const [rows, allAccounts] = await Promise.all([
    prisma.dailyCount.findMany({ where: { day: { gte: start } } }),
    first._min.day ? prisma.user.count({ where: { createdAt: { gte: start } } }) : 0,
  ]);

  const totals = new Map<string, number>();
  const visitsOn = new Map<number, number>();
  for (const { day, name, count } of rows) {
    totals.set(name, (totals.get(name) ?? 0) + count);
    if (name.endsWith('.visit')) {
      visitsOn.set(day.getTime(), (visitsOn.get(day.getTime()) ?? 0) + count);
    }
  }
  const total = (name: CountName) => totals.get(name) ?? 0;

  const sources = VISIT_SOURCES.map((source) => ({
    source,
    visits: total(`${source}.visit`),
    fish: total(`${source}.fish`),
    accounts: total(`${source}.account`),
  }));
  // Some accounts begin where nothing is counted, such as a TV code or the iPhone app.
  const known = sources.reduce((sum, { source, accounts }) => {
    return source === 'other' ? sum : sum + accounts;
  }, 0);
  for (const row of sources) {
    if (row.source === 'other') row.accounts = Math.max(row.accounts, allAccounts - known);
  }

  const perDay = [];
  for (let time = today.getTime() - (days - 1) * DAY_MS; time <= today.getTime(); time += DAY_MS) {
    perDay.push({
      day: new Date(time).toISOString().slice(0, 10),
      visits: visitsOn.get(time) ?? 0,
    });
  }

  return {
    since: first._min.day?.toISOString().slice(0, 10) ?? null,
    sources,
    perDay,
    printed: total('print'),
    shared: total('share'),
  };
}
