import { useState } from 'react';
import { ThreeAquariumView } from '../../components/Aquarium3D/ThreeAquariumView';
import type { CreatedFish } from '../../types/fish';
import { HERO_APPEARANCE } from './landingFish';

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
    <div className={`landing-tank__live${ready ? ' is-ready' : ''}`}>
      <ThreeAquariumView
        createdFish={fish}
        appearance={HERO_APPEARANCE}
        embedded
        onTouch={() => setTouched(true)}
        showDebugStats={false}
        preview={{
          maxPixels: MAX_PIXELS,
          onReady: () => setReady(true),
          onLastFrame,
          onGiveUp,
        }}
      />
      {!touched && <p className="landing-tank__hint">Tap the water to feed the fish</p>}
    </div>
  );
}
