import { useEffect, useState, type Ref } from 'react';

import { ThreeAquariumView } from '../Aquarium3D/ThreeAquariumView';
import type { AquariumTouch, AquariumViewHandle } from '../../types/aquarium-touch';
import type { CreatedFish } from '../../types/fish';
import type { AquariumCustomization } from '../../features/aquarium-customization/types';

import { Icon } from '../ui/Icon';
import './MobileAquariumViewer.css';

type Props = {
  fish: CreatedFish[];
  appearance: AquariumCustomization;
  feedSequence: number;
  /** The aquarium is on a TV now, so touches show there too. */
  onTv: boolean;
  viewRef: Ref<AquariumViewHandle>;
  onTouch: (touch: AquariumTouch) => void;
  onClose: () => void;
};

export function MobileAquariumViewer({
  fish,
  appearance,
  feedSequence,
  onTv,
  viewRef,
  onTouch,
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
      <button
        type="button"
        className="mobile-aquarium-viewer__close"
        onClick={handleClose}
        aria-label="Close aquarium viewer"
      >
        <Icon name="close" />
      </button>

      <div className="mobile-aquarium-viewer__scene">
        <ThreeAquariumView
          createdFish={fish}
          appearance={appearance}
          feedSequence={feedSequence}
          ref={viewRef}
          onTouch={(touch) => {
            setTouched(true);
            onTouch(touch);
          }}
          showDebugStats={false}
        />
      </div>

      {!touched && fish.length > 0 && (
        <p className="mobile-aquarium-viewer__hint">
          Tap the water to feed. Tap a fish to say hello.
          {onTv && ' Your TV shows it too.'}
        </p>
      )}
    </div>
  );
}
