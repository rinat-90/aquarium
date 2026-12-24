import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';

import { ModelSprite } from '../../components/AquariumWindow/FishSprite';
import { LanguageSwitch } from '../../components/LanguageSwitch/LanguageSwitch';
import { SiteFooter } from '../../components/SiteFooter/SiteFooter';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { RESIDENTS, visitorFish } from '../../components/WelcomeTank/welcomeFish';
import { WelcomeTank } from '../../components/WelcomeTank/WelcomeTank';
import { AQUARIUM_THEMES } from '../../features/aquarium-customization/themeRegistry';
import { authClient } from '../../lib/auth-client';
import { firstFishName, readFirstFish, saveFirstFish, type FirstFish } from '../../lib/first-fish';
import { rememberSignedIn, wasSignedIn } from '../../lib/signed-in-hint';
import { countStep } from '../../lib/visit-counts';
import { StudioSkeleton } from '../../components/skeletons/PageSkeletons';
import { DashboardSkeleton } from '../../app/RouteSkeleton';
import { t } from '../../i18n';
import '../../components/ui/ui.css';
import './LandingPage.css';

const TryDrawing = lazy(() =>
  import('./TryDrawing').then((module) => ({ default: module.TryDrawing })),
);

// The richest looks first. The TV above already shows the last one.
const PLACES_TO_LIVE = [...AQUARIUM_THEMES.slice(0, -1).reverse(), AQUARIUM_THEMES.at(-1)!];

/** To the right of the words. */
const FISH_PLACES: CSSProperties[] = [
  { left: '60%', top: '27%', width: '15%' },
  { left: '82%', top: '42%', width: '9%' },
  { left: '40%', top: '56%', width: '10%' },
  { left: '88%', top: '20%', width: '9%' },
  { left: '66%', top: '48%', width: '17%' },
];

/** What a visitor without an account sees first. Everyone else goes to their aquariums. */
export function LandingPage() {
  const { data: session, isPending } = authClient.useSession();
  // Someone who was signed in here should not see this page flash by.
  const [expectSession] = useState(wasSignedIn);

  useEffect(() => {
    if (!isPending && !session) rememberSignedIn(false);
  }, [isPending, session]);

  if (session) return <Navigate to="/aquariums" replace />;
  if (isPending && expectSession) {
    return <DashboardSkeleton />;
  }
  return <Landing />;
}

function Landing() {
  // In the address, so that Back on a phone leaves the drawing, not the site.
  const [searchParams, setSearchParams] = useSearchParams();
  const [myFish, setMyFish] = useState<FirstFish | null>(readFirstFish);

  const fish = useMemo(() => (myFish ? [...RESIDENTS, visitorFish(myFish)] : RESIDENTS), [myFish]);

  const startDrawing = () => setSearchParams({ draw: '1' });
  const stopDrawing = () => setSearchParams({}, { replace: true });

  if (searchParams.has('draw')) {
    return (
      <Suspense fallback={<StudioSkeleton title={t('Draw a fish')} />}>
        <TryDrawing
          onBack={stopDrawing}
          onDone={(drawn) => {
            saveFirstFish(drawn);
            countStep('fish');
            setMyFish(drawn);
            stopDrawing();
          }}
        />
      </Suspense>
    );
  }

  const mainAction = myFish ? (
    <Link className="ui-button ui-button--primary landing-action" to="/signup">
      {t('Create an aquarium')}
    </Link>
  ) : (
    <Button className="landing-action" onClick={startDrawing}>
      <Icon name="brush" />
      {t('Draw a fish')}
    </Button>
  );

  return (
    <div className="landing">
      <section className="landing-hero">
        <WelcomeTank fish={fish} places={FISH_PLACES} />

        <header className="landing-bar">
          <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
          <div className="landing-bar__links">
            <LanguageSwitch className="ui-button ui-button--ghost" />
            <Link className="ui-button ui-button--ghost" to="/login">
              {t('Sign in')}
            </Link>
          </div>
        </header>

        <div className="landing-hero__words">
          {myFish ? (
            <div role="status">
              <h1>{t('{name} is swimming.', { name: firstFishName(myFish) })}</h1>
              <p>{t('Create an aquarium to keep this fish and give it company.')}</p>
            </div>
          ) : (
            <>
              <h1>{t('Draw a fish. Watch it swim.')}</h1>
              <p>{t('A living aquarium for your TV, filled with the fish your family draws.')}</p>
            </>
          )}
          <div className="landing-hero__actions">
            {mainAction}
            {myFish && (
              <Button variant="ghost" onClick={startDrawing}>
                {t('Draw a different one')}
              </Button>
            )}
          </div>
        </div>
      </section>

      <main>
        <section className="landing-section landing-paper">
          <h2>{t('From the kitchen table to the TV')}</h2>
          <ol className="landing-paper__steps">
            <li>
              <img
                src="/scenes/make-draw.webp"
                alt={t('A crayon drawing of an orange fish on a sheet of paper')}
                width={720}
                height={540}
                loading="lazy"
              />
              <p>{t('Draw a fish on paper.')}</p>
            </li>
            <li>
              <img
                src="/scenes/make-scan.webp"
                alt={t('The same drawing seen through a phone camera')}
                width={720}
                height={540}
                loading="lazy"
              />
              <p>{t('Take a photo. The paper disappears and the fish stays.')}</p>
            </li>
            <li className="landing-paper__tv">
              <div
                className="landing-tv"
                role="img"
                aria-label={t('The crayon fish swimming in a coral reef on a TV')}
              >
                <div className="landing-tv__screen">
                  <img src="/scenes/coral-canyon.webp" alt="" loading="lazy" />
                  <span className="landing-tv__swimmer">
                    <img src="/scenes/crayon-fish.webp" alt="" loading="lazy" />
                  </span>
                  <ModelSprite
                    species="angelfish"
                    bodyColor="#ffd84d"
                    finColor="#f4f1e4"
                    style={{ left: '24%', top: '22%', width: '11%' }}
                  />
                  <ModelSprite
                    species="clownfish"
                    bodyColor="#ff6a13"
                    finColor="#ff7d1f"
                    style={{ left: '70%', top: '54%', width: '10%', transform: 'scaleX(-1)' }}
                  />
                </div>
              </div>
              <p>{t('It swims on the big screen with all your other fish.')}</p>
            </li>
          </ol>
          <p className="landing-aside">
            {t('Want lines to color in?')}{' '}
            <Link to="/coloring-pages">{t('Print a free coloring page')}</Link>.{' '}
            {t('No paper around? Draw on the screen, or color in a 3D fish.')}
          </p>
        </section>

        <section className="landing-section landing-together">
          <img
            className="landing-together__phone"
            src="/scenes/phone-feeding.webp"
            alt={t('Fish swimming to food dropped from a phone')}
            width={640}
            height={1160}
            loading="lazy"
          />
          <div>
            <h2>{t('Everyone in the room can play')}</h2>
            <dl>
              <dt>{t('Put it on the TV')}</dt>
              <dd>{t("Open Drawarium in the TV's browser and scan the code with your phone.")}</dd>
              <dt>{t('Feed the fish from the sofa')}</dt>
              <dd>
                {t('Tap the water on your phone. The food drops in the same place on the TV.')}
              </dd>
              <dt>{t('Let guests add their own')}</dt>
              <dd>
                {t("They scan a code on the TV and draw a fish. They don't need an account.")}
              </dd>
            </dl>
          </div>
        </section>

        <section className="landing-places" aria-labelledby="landing-places-title">
          <h2 id="landing-places-title">{t('Pick a home for them')}</h2>
          {/* Focusable, so the keyboard can scroll it. */}
          <ul tabIndex={0} aria-labelledby="landing-places-title">
            {PLACES_TO_LIVE.map((theme) => (
              <li key={theme.id}>
                <img
                  src={`/scenes/${theme.id}.webp`}
                  alt=""
                  width={1440}
                  height={810}
                  loading="lazy"
                />
                {t(theme.name)}
              </li>
            ))}
          </ul>
        </section>

        <section className="landing-end">
          <h2>{myFish ? t('Give your fish a home') : t('What will your fish look like?')}</h2>
          {mainAction}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
