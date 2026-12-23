import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ModelSprite } from '../../components/AquariumWindow/FishSprite';
import { toFishSpecies } from '../../config/fishSpecies';
import type { CreatedFish } from '../../types/fish';
import { LiveBoundary } from '../AquariumsPage/LiveBoundary';
import { canShowLiveCards, giveUpLiveCards } from '../AquariumsPage/liveSupport';
import { HERO_THEME } from './landingFish';

// The 3D code is large. The page opens without waiting for it.
const LiveTank = lazy(() => import('./LiveTank').then((module) => ({ default: module.LiveTank })));

/** Let the words and the still picture appear first. */
const LIVE_DELAY_MS = 300;

/** Where the fish are in the still picture. The visitor's own fish takes the last place. */
const PLACES: CSSProperties[] = [
  { left: '60%', top: '27%', width: '15%' },
  { left: '82%', top: '42%', width: '9%' },
  { left: '40%', top: '56%', width: '10%' },
  { left: '88%', top: '20%', width: '9%' },
  { left: '66%', top: '48%', width: '17%' },
];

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

/** The aquarium behind the first words. Still at first, then alive while it is on screen. */
export function HeroTank({ fish }: { fish: CreatedFish[] }) {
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
    <div className="landing-tank" ref={tankRef} aria-hidden="true">
      <img
        className="landing-tank__scene"
        src={`/scenes/${HERO_THEME.id}.webp`}
        alt=""
        fetchPriority="high"
      />
      {fish.map((item, index) => (
        <StillFish key={item.id} fish={item} place={PLACES[index % PLACES.length]} />
      ))}
      <canvas ref={lastFrameRef} className="landing-tank__last-frame" width={0} height={0} />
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
