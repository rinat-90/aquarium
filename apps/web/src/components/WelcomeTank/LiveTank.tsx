import { useState } from 'react';
import { ThreeAquariumView } from '../Aquarium3D/ThreeAquariumView';
import { isTvBrowser } from '../../lib/tv-browser';
import type { CreatedFish } from '../../types/fish';
import { WELCOME_APPEARANCE } from './welcomeFish';

/** Sharp enough for a large screen. A slower one gets fewer pixels by itself. */
const MAX_PIXELS = 2_600_000;

type Props = {
  fish: CreatedFish[];
  onLastFrame: (canvas: HTMLCanvasElement) => void;
  onGiveUp: () => void;
};

/** The real aquarium. It fades in over the still picture. */
export function LiveTank({ fish, onLastFrame, onGiveUp }: Props) {
  const [ready, setReady] = useState(false);
  const [touched, setTouched] = useState(false);

  return (
    <div className={`welcome-tank__live${ready ? ' is-ready' : ''}`}>
      <ThreeAquariumView
        createdFish={fish}
        appearance={WELCOME_APPEARANCE}
        embedded
        tv={isTvBrowser()}
        onTouch={() => setTouched(true)}
        showDebugStats={false}
        preview={{
          maxPixels: MAX_PIXELS,
          onReady: () => setReady(true),
          onLastFrame,
          onGiveUp,
        }}
      />
      {!touched && <p className="welcome-tank__hint">Tap the water to feed the fish</p>}
    </div>
  );
}
