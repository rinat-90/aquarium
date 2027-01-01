import { scrubMessage, scrubPath, scrubStack } from './scrub.js';

export type ErrorSource = 'server' | 'web' | 'tv' | 'app';

export type ErrorReport = {
  source: ErrorSource;
  name: string;
  message: string;
  stack?: string;
  /** Address of the page, or the request that failed. */
  page?: string;
  browser?: string;
  version?: string;
};

type Problem = {
  source: ErrorSource;
  title: string;
  stack: string[];
  page: string;
  browser: string;
  version: string;
  /** Times seen since the last email about it. */
  count: number;
  /** When counting started. */
  since: number;
  /** How many times it must be seen within a day to be worth an email. */
  needed: number;
  /** When it was last emailed, or null while its first email waits. */
  emailedAt: number | null;
};

type Options = {
  /** Sends one email. Without it, problems only go to the log. */
  send?: (email: { subject: string; text: string }) => Promise<unknown>;
  log: (details: Record<string, unknown>, message: string) => void;
  now?: () => number;
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Wait a little, so that a burst of problems arrives as one email. */
export const COLLECT_MS = MINUTE;
const RETRY_MS = 10 * MINUTE;
/** The same problem is emailed at most once a day. */
const REPEAT_MS = DAY;
const MAX_PROBLEMS = 300;
/**
 * Anyone can post a browser report, so those have their own daily limit.
 * A flood of them can then never hold back alerts about the server.
 */
const MAX_EMAILS_PER_DAY = 10;

const SOURCE_NAMES: Record<ErrorSource, string> = {
  server: 'Server',
  web: 'Website',
  tv: 'TV',
  app: 'iPhone app',
};

/** The visitor's browser has no 3D graphics or is too old. Mostly robots, and nothing to fix. */
const VISITORS_BROWSER =
  /Error creating WebGL context|^AppDidNotStart: This browser is too old to run the app$/;
/** A file did not arrive. Once is a weak connection, several times may be a broken release. */
const LOST_FILE =
  /dynamically imported module|Importing a module script failed|Unable to preload CSS|\[object Event\]$/i;
const LOST_FILE_TIMES = 3;

/** A TV always counts, since families buy one to show the aquarium. */
function timesNeeded(source: ErrorSource, title: string): number {
  if (source !== 'web') return 1;
  if (VISITORS_BROWSER.test(title)) return Infinity;
  return LOST_FILE.test(title) ? LOST_FILE_TIMES : 1;
}

function describe(problem: Problem): string {
  return [
    `${SOURCE_NAMES[problem.source]}: ${problem.title}`,
    `Where: ${problem.page || 'unknown'}`,
    ...(problem.browser ? [`Browser: ${problem.browser}`] : []),
    ...(problem.version ? [`Version: ${problem.version}`] : []),
    `Times: ${problem.count}`,
    ...problem.stack.map((line) => `  ${line}`),
  ].join('\n');
}

/** Groups equal errors and emails those worth a look to the owner, without personal data. */
export function createErrorAlerts({ send, log, now = Date.now }: Options) {
  const problems = new Map<string, Problem>();
  const lanes = {
    server: { emails: [] as number[], timer: undefined as NodeJS.Timeout | undefined },
    browser: { emails: [] as number[], timer: undefined as NodeJS.Timeout | undefined },
  };
  type Lane = keyof typeof lanes;
  const laneOf = (source: ErrorSource): Lane => (source === 'server' ? 'server' : 'browser');

  function due(lane: Lane) {
    return [...problems.values()].filter(
      (item) =>
        laneOf(item.source) === lane &&
        item.count >= item.needed &&
        (item.emailedAt === null || now() - item.emailedAt >= REPEAT_MS),
    );
  }

  function schedule(lane: Lane, delay: number) {
    if (!send || lanes[lane].timer) return;
    lanes[lane].timer = setTimeout(() => void flushLane(lane), delay);
    // Waiting to send must not keep a closing server alive.
    lanes[lane].timer.unref();
  }

  async function flushLane(lane: Lane) {
    const state = lanes[lane];
    clearTimeout(state.timer);
    state.timer = undefined;

    const items = due(lane);
    if (!send || items.length === 0) return;

    state.emails = state.emails.filter((time) => now() - time < DAY);
    if (state.emails.length >= MAX_EMAILS_PER_DAY) return;
    state.emails.push(now());

    const sent = items.map((item) => ({ item, count: item.count, emailedAt: item.emailedAt }));
    const text = [
      ...items.map(describe),
      'You get one email a day at most about the same problem. Names, emails and drawings are left out.',
    ].join('\n\n');
    const subject =
      items.length === 1
        ? `Drawarium error: ${items[0]!.title}`.slice(0, 120)
        : `Drawarium: ${items.length} new errors`;

    for (const item of items) {
      item.count = 0;
      item.emailedAt = now();
    }

    try {
      await send({ subject, text });
    } catch (error) {
      for (const { item, count, emailedAt } of sent) {
        item.count += count;
        item.emailedAt = emailedAt;
      }
      const reason = error instanceof Error ? scrubMessage(error.name, error.message) : 'unknown';
      log({ reason }, 'Could not email an error alert');
      schedule(lane, RETRY_MS);
    }
  }

  return {
    report(report: ErrorReport) {
      const title = `${report.name}: ${scrubMessage(report.name, report.message)}`;
      const stack = scrubStack(report.stack ?? '');
      const page = scrubPath(report.page ?? '');
      const details = {
        source: report.source,
        title,
        page,
        stack,
        browser: report.browser ?? '',
        version: report.version ?? '',
      };
      log(details, 'Error report');

      const key = [report.source, title.replace(/\d+/g, '#'), stack[0] ?? page].join('|');
      let problem = problems.get(key);
      if (!problem) {
        if (problems.size >= MAX_PROBLEMS) problems.delete(problems.keys().next().value!);
        problem = {
          ...details,
          count: 0,
          since: now(),
          needed: timesNeeded(report.source, title),
          emailedAt: null,
        };
        problems.set(key, problem);
      }
      if (problem.needed > 1 && now() - problem.since >= DAY) {
        problem.count = 0;
        problem.since = now();
      }
      problem.count += 1;

      const lane = laneOf(report.source);
      if (due(lane).length > 0) schedule(lane, COLLECT_MS);
    },

    /** Send what is waiting now, for example before the server closes. */
    async flush() {
      await Promise.all([flushLane('server'), flushLane('browser')]);
    },
  };
}

type ErrorAlerts = ReturnType<typeof createErrorAlerts>;

let alerts: ErrorAlerts | undefined;
const reported = new WeakSet<object>();

export function startErrorAlerts(options: Options): ErrorAlerts {
  alerts = createErrorAlerts(options);
  return alerts;
}

export function reportBrowserError(
  report: ErrorReport & { source: Exclude<ErrorSource, 'server'> },
) {
  alerts?.report(report);
}

/** Report a server error. The same error passing several handlers counts once. */
export function reportServerError(error: unknown, page: string) {
  if (typeof error === 'object' && error !== null) {
    if (reported.has(error)) return;
    reported.add(error);
  }
  const known = error instanceof Error ? error : new Error(String(error));
  alerts?.report({
    source: 'server',
    name: known.name,
    message: known.message,
    stack: known.stack,
    page,
    version: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7),
  });
}

/** Send what is waiting, but never hold up a closing server for long. */
export async function flushErrorAlerts() {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    alerts?.flush(),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, 5_000);
    }),
  ]);
  clearTimeout(timer);
}
