import { useEffect, useState } from 'react';
import { VisitorsSkeleton } from '../../components/skeletons/PageSkeletons';
import { Button } from '../../components/ui/Button';
import { ApiError } from '../../lib/api-client';
import { reportError } from '../../lib/report-error';
import { visitsApi, type VisitReport } from '../../lib/visits-api';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import './VisitorsPage.css';

const PERIODS = [7, 30, 90];

const SOURCE_NAMES: Record<string, string> = {
  home: 'Home page',
  shared: 'Shared fish',
  coloring: 'Coloring pages',
  printed: 'Code on a printed page',
  guest: 'Guest code on a TV',
  other: 'Everything else',
};

const visits = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'visit' : 'visits'}`;

/** The server counts in UTC days, so the browser must not shift them. */
const dayName = (day: string) =>
  new Date(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Whether shared fish and coloring pages bring anyone. Only the owner of the site can open it. */
export function VisitorsPage() {
  const [days, setDays] = useState(30);
  const [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState<VisitReport | null>(null);
  const [problem, setProblem] = useState<'failed' | 'not-found' | null>(null);

  useEffect(() => {
    let cancelled = false;
    visitsApi.report(days).then(
      (loaded) => {
        if (cancelled) return;
        setReport(loaded);
        setProblem(null);
      },
      (error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) {
          setProblem('not-found');
        } else {
          reportError(error);
          setProblem('failed');
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [days, attempt]);

  if (problem === 'not-found') return <ErrorPage notFound />;

  return (
    <div className="visitors">
      <div className="page-head">
        <h1>Visitors</h1>
      </div>

      <div className="ui-segments visitors__period" role="group" aria-label="Period">
        {PERIODS.map((period) => (
          <button
            key={period}
            type="button"
            aria-pressed={period === days}
            onClick={() => setDays(period)}
          >
            {period} days
          </button>
        ))}
      </div>

      {problem === 'failed' ? (
        <div role="alert">
          <p>The numbers didn&apos;t load. Check your connection and try again.</p>
          <Button
            onClick={() => {
              setProblem(null);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : report ? (
        <Numbers report={report} />
      ) : (
        <VisitorsSkeleton />
      )}
    </div>
  );
}

function Numbers({ report }: { report: VisitReport }) {
  const total = report.perDay.reduce((sum, day) => sum + day.visits, 0);

  return (
    <>
      <VisitsPerDay perDay={report.perDay} total={total} />

      <table className="visitors__table">
        <thead>
          <tr>
            <th scope="col">Came through</th>
            <th scope="col">Visits</th>
            <th scope="col">Made a fish</th>
            <th scope="col">New accounts</th>
          </tr>
        </thead>
        <tbody>
          {report.sources.map((row) => (
            <tr key={row.source}>
              <th scope="row">{SOURCE_NAMES[row.source] ?? row.source}</th>
              <td>{row.visits.toLocaleString()}</td>
              <td>{row.fish.toLocaleString()}</td>
              <td>{row.accounts.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="visitors__more">
        <div>
          <dt>Coloring pages printed or saved</dt>
          <dd>{report.printed.toLocaleString()}</dd>
        </div>
        <div>
          <dt>New links to a fish</dt>
          <dd>{report.shared.toLocaleString()}</dd>
        </div>
      </dl>

      <p className="visitors__note">
        A visit is somebody without an account here opening the site. We don&apos;t follow anyone,
        so a person who comes back counts again. Days start at midnight UTC.
        {report.since && ` Counting since ${dayName(report.since)}.`}
      </p>
    </>
  );
}

type PerDayProps = { perDay: VisitReport['perDay']; total: number };

function VisitsPerDay({ perDay, total }: PerDayProps) {
  // Pointing at a day, or tapping it, shows its number in place of the total.
  const [picked, setPicked] = useState<string | null>(null);
  const day = perDay.find((item) => item.day === picked);
  const most = Math.max(1, ...perDay.map((item) => item.visits));

  return (
    <>
      <p className="visitors__total">
        <strong>{visits(day ? day.visits : total)}</strong>
        {day && <span>{dayName(day.day)}</span>}
      </p>
      <div
        className="visitors__chart"
        role="img"
        aria-label={`Visits per day, ${most} at most`}
        onPointerLeave={(event) => {
          // A finger always leaves. The day it tapped stays.
          if (event.pointerType === 'mouse') setPicked(null);
        }}
      >
        {perDay.map((item) => (
          <span
            key={item.day}
            className={item.day === picked ? 'is-picked' : undefined}
            onPointerEnter={() => setPicked(item.day)}
            onPointerDown={() => setPicked(item.day)}
          >
            <i style={{ height: `${(item.visits / most) * 100}%` }} />
          </span>
        ))}
      </div>
      <p className="visitors__dates" aria-hidden="true">
        <span>{dayName(perDay[0]!.day)}</span>
        <span>Today</span>
      </p>
    </>
  );
}
