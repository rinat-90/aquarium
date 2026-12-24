import { lazy, Suspense, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { ApiAquarium } from '../../lib/aquarium-api';
import { AquariumWindow } from '../../components/AquariumWindow/AquariumWindow';
import { LiveBoundary } from './LiveBoundary';
import { canShowLiveCards, giveUpLiveCards } from './liveSupport';
import { plural, t } from '../../i18n';

// The 3D code is large. The page opens without waiting for it.
const LiveAquarium = lazy(() =>
  import('./LiveAquarium').then((module) => ({ default: module.LiveAquarium })),
);

type AquariumCardProps = {
  aquarium: ApiAquarium;
  isBroadcasting?: boolean;
  /** The first aquarium gets the full width. */
  featured?: boolean;
  /** Show the real aquarium instead of a still picture. */
  live?: boolean;
};

export function AquariumCard({
  aquarium,
  isBroadcasting = false,
  featured = false,
  live = false,
}: AquariumCardProps) {
  const count = aquarium.fish.length;
  const lastFrameRef = useRef<HTMLCanvasElement>(null);
  const [gaveUp, setGaveUp] = useState(false);

  // The fish stop where they are when another aquarium comes alive.
  function keepLastFrame(source: HTMLCanvasElement) {
    const canvas = lastFrameRef.current;
    if (!canvas) return;
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext('2d')?.drawImage(source, 0, 0);
  }

  function giveUp() {
    giveUpLiveCards();
    setGaveUp(true);
  }

  return (
    <Link
      className={`aquarium-card${featured ? ' aquarium-card--featured' : ''}`}
      to={`/aquariums/${encodeURIComponent(aquarium.id)}`}
      data-aquarium-id={aquarium.id}
    >
      <AquariumWindow
        aquarium={aquarium}
        sizes={featured ? '(max-width: 1300px) 100vw, 1240px' : '(max-width: 720px) 100vw, 400px'}
        eager={featured}
      >
        <canvas
          ref={lastFrameRef}
          className="aquarium-card__last-frame"
          width={0}
          height={0}
          aria-hidden="true"
        />
        {live && !gaveUp && canShowLiveCards() && (
          <LiveBoundary onFail={giveUp}>
            <Suspense fallback={null}>
              <LiveAquarium aquarium={aquarium} onLastFrame={keepLastFrame} onGiveUp={giveUp} />
            </Suspense>
          </LiveBoundary>
        )}
      </AquariumWindow>
      <span className="aquarium-card__label">
        <strong>{aquarium.name}</strong>
        <span>
          {count === 0 ? t('No fish yet') : plural(count, '{count} fish', '{count} fish')}
        </span>
        {isBroadcasting && <span className="aquarium-card__live">{t('On TV now')}</span>}
      </span>
    </Link>
  );
}
