import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useParams } from 'react-router';

import { SceneSkeleton } from '../../components/skeletons/PageSkeletons';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { RESIDENTS } from '../../components/WelcomeTank/welcomeFish';
import { WelcomeTank } from '../../components/WelcomeTank/WelcomeTank';
import { mapApiFish } from '../../lib/mapApiFish';
import { reportError } from '../../lib/report-error';
import { isNotShared, shareApi } from '../../lib/share-api';
import { wasSignedIn } from '../../lib/signed-in-hint';
import type { CreatedFish } from '../../types/fish';
import { t } from '../../i18n';
import '../../components/ui/ui.css';
import '../LandingPage/LandingPage.css';
import './SharedFishPage.css';

// Company for the shared fish. The crayon one would steal the show.
const COMPANY = RESIDENTS.filter((fish) => fish.type === '3d').slice(0, 2);

/** Where they are until the water moves. The shared fish has the last place. */
const PLACES: CSSProperties[] = [
  { left: '80%', top: '26%', width: '9%' },
  { left: '56%', top: '20%', width: '9%' },
  { left: '56%', top: '42%', width: '26%' },
];

type State = { fish: CreatedFish } | 'loading' | 'gone' | 'failed';

/** What people see when somebody sends them a fish. */
export function SharedFishPage() {
  const { code = '' } = useParams<{ code: string }>();
  const [state, setState] = useState<State>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    shareApi
      .fish(code)
      .then((fish) => mapApiFish({ ...fish, id: code }, () => shareApi.texture(code)))
      .then(
        // Everybody came to see this one, so it is never tiny.
        (fish) => !cancelled && setState({ fish: { ...fish, size: Math.max(1.3, fish.size) } }),
        (error: unknown) => {
          if (cancelled) return;
          if (isNotShared(error)) {
            setState('gone');
          } else {
            reportError(error);
            setState('failed');
          }
        },
      );
    return () => {
      cancelled = true;
    };
  }, [code, attempt]);

  const fish = typeof state === 'object' ? state.fish : null;
  const tank = useMemo(() => (fish ? [...COMPANY, fish] : COMPANY), [fish]);

  if (state === 'loading') return <SceneSkeleton />;

  const drawOne = (label: string) => (
    <Link
      className="ui-button ui-button--primary landing-action"
      to={wasSignedIn() ? '/fish/create' : '/?draw=1'}
    >
      <Icon name="brush" />
      {label}
    </Link>
  );

  return (
    <main className="landing shared-fish">
      <section className="landing-hero">
        <WelcomeTank fish={tank} places={PLACES} />

        <header className="landing-bar">
          <Link to="/">
            <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
          </Link>
        </header>

        <div className="landing-hero__words">
          {fish ? (
            <>
              <h1>{t('Meet {name}', { name: fish.name })}</h1>
              <p>
                {fish.type === 'drawn'
                  ? t('Somebody drew this fish, and now it swims. Yours can too.')
                  : t('Somebody made this fish in Drawarium. You can draw one of your own.')}
              </p>
              <div className="landing-hero__actions">{drawOne(t('Draw your own fish'))}</div>
            </>
          ) : state === 'gone' ? (
            <>
              <h1>{t('This fish swam away')}</h1>
              <p>{t('The link no longer works. You can still draw a fish of your own.')}</p>
              <div className="landing-hero__actions">{drawOne(t('Draw a fish'))}</div>
            </>
          ) : (
            <>
              <h1>{t("The fish didn't load")}</h1>
              <p>{t('Check your connection and try again.')}</p>
              <div className="landing-hero__actions">
                <Button
                  className="landing-action"
                  onClick={() => {
                    setState('loading');
                    setAttempt(attempt + 1);
                  }}
                >
                  {t('Try again')}
                </Button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
