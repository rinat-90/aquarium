import { useEffect, useState, type Ref } from 'react';

import { ThreeAquariumView } from '../Aquarium3D/ThreeAquariumView';
import type { WaterEffect } from '../../features/ambience/synthesizeWater';
import type { MovementLink } from '../../lib/shared-movement';
import type { AquariumTouch, AquariumViewHandle } from '../../types/aquarium-touch';
import type { CreatedFish } from '../../types/fish';
import type { AquariumCustomization } from '../../features/aquarium-customization/types';

import { Icon } from '../ui/Icon';
import { SceneSkeleton } from '../skeletons/PageSkeletons';
import './MobileAquariumViewer.css';

type Props = {
  /** The aquarium and its fish are not here yet. */
  loading: boolean;
  fish: CreatedFish[];
  appearance: AquariumCustomization;
  feedSequence: number;
  /** The aquarium is on a TV now, so touches show there too. */
  onTv: boolean;
  viewRef: Ref<AquariumViewHandle>;
  onTouch: (touch: AquariumTouch) => void;
  movement?: MovementLink;
  evening?: boolean;
  onWaterSound: (effect: WaterEffect) => void;
  /** Whether this phone plays the water. */
  sound: boolean;
  onSound: (on: boolean) => void;
  onClose: () => void;
};

export function MobileAquariumViewer({
  loading,
  fish,
  appearance,
  feedSequence,
  onTv,
  viewRef,
  onTouch,
  movement,
  evening,
  onWaterSound,
  sound,
  onSound,
  onClose,
}: Props) {
  // The first touch shows that the hint is understood.
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    // The whole page goes fullscreen: a single fullscreen element would hide
    // everything outside it, such as the first-fish celebration.
    const element = document.documentElement;

    // Fullscreen isn't supported in every mobile browser.
    if (element.requestFullscreen) {
      void element.requestFullscreen().catch(() => {
        // Manual landscape mode still works.
      });
    }

    return () => {
      if (document.fullscreenElement === element) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const handleClose = () => {
    onClose();
  };

  return (
    <div className="mobile-aquarium-viewer">
      <div className="mobile-aquarium-viewer__controls">
        <button
          type="button"
          onClick={() => onSound(!sound)}
          aria-label="Water sounds"
          aria-pressed={sound}
        >
          <Icon name={sound ? 'sound' : 'soundOff'} />
        </button>
        <button type="button" onClick={handleClose} aria-label="Close aquarium viewer">
          <Icon name="close" />
        </button>
      </div>

      <div className="mobile-aquarium-viewer__scene">
        <ThreeAquariumView
          createdFish={fish}
          appearance={appearance}
          feedSequence={feedSequence}
          evening={evening}
          onSound={onWaterSound}
          ref={viewRef}
          movement={movement}
          onTouch={(touch) => {
            setTouched(true);
            onTouch(touch);
          }}
          showDebugStats={false}
        />
      </div>

      {loading && <SceneSkeleton inside />}

      {!touched && fish.length > 0 && (
        <p className="mobile-aquarium-viewer__hint">
          {/* One text, so that it also changes on a page translated by the browser. */}
          {`Tap the water to feed. Tap a fish to say hello.${onTv ? ' Your TV shows it too.' : ''}`}
        </p>
      )}
    </div>
  );
}
