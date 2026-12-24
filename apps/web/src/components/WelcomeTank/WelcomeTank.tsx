import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ModelSprite } from '../AquariumWindow/FishSprite';
import { toFishSpecies } from '../../config/fishSpecies';
import type { CreatedFish } from '../../types/fish';
import { LiveBoundary } from '../../pages/AquariumsPage/LiveBoundary';
import { canShowLiveCards, giveUpLiveCards } from '../../pages/AquariumsPage/liveSupport';
import { WELCOME_THEME } from './welcomeFish';
import './WelcomeTank.css';

// The 3D code is large. The page opens without waiting for it.
const LiveTank = lazy(() => import('./LiveTank').then((module) => ({ default: module.LiveTank })));

/** Let the words and the still picture appear first. */
const LIVE_DELAY_MS = 300;

function StillFish({ fish, place }: { fish: CreatedFish; place: CSSProperties }) {
  if (fish.type === '3d') {
    return (
      <ModelSprite
        species={toFishSpecies(fish.model)}
        bodyColor={fish.bodyColor}
        finColor={fish.finColor}
        style={place}
      />
    );
  }
  return (
    <span className="fish-sprite" style={place} aria-hidden="true">
      <img
        src={fish.image}
        alt=""
        className={fish.headDirection === 'left' ? 'is-mirrored' : undefined}
      />
    </span>
  );
}

type Props = {
  fish: CreatedFish[];
  /** Where the fish are in the still picture. The visitor's own fish takes the last place. */
  places: CSSProperties[];
};

/** The aquarium a visitor meets. Still at first, then alive while it is on screen. */
export function WelcomeTank({ fish, places }: Props) {
  const tankRef = useRef<HTMLDivElement>(null);
  const lastFrameRef = useRef<HTMLCanvasElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [gaveUp, setGaveUp] = useState(() => !canShowLiveCards());
  const live = onScreen && !gaveUp;

  useEffect(() => {
    const tank = tankRef.current;
    if (!tank || gaveUp) return;
    let timer = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        if (entry.isIntersecting) timer = window.setTimeout(() => setOnScreen(true), LIVE_DELAY_MS);
        else setOnScreen(false);
      },
      { threshold: 0.05 },
    );
    observer.observe(tank);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [gaveUp]);

  // Scrolling back up finds the fish where they were.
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
    <div className="welcome-tank" ref={tankRef} aria-hidden="true">
      <img
        className="welcome-tank__scene"
        src={`/scenes/${WELCOME_THEME.id}.webp`}
        alt=""
        fetchPriority="high"
      />
      {fish.map((item, index) => (
        <StillFish key={item.id} fish={item} place={places[index % places.length]} />
      ))}
      {/* On a screen that gave up, a new fish may not have swum in yet. The still ones are all here. */}
      {!gaveUp && (
        <canvas ref={lastFrameRef} className="welcome-tank__last-frame" width={0} height={0} />
      )}
      {live && (
        <LiveBoundary onFail={giveUp}>
          <Suspense fallback={null}>
            <LiveTank fish={fish} onLastFrame={keepLastFrame} onGiveUp={giveUp} />
          </Suspense>
        </LiveBoundary>
      )}
    </div>
  );
}
