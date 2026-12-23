import { useEffect, useRef } from 'react';

import { ThreeAquariumView } from '../Aquarium3D/ThreeAquariumView';
import type { CreatedFish } from '../../types/fish';
import type { AquariumCustomization } from '../../features/aquarium-customization/types';

import './MobileAquariumViewer.css';

type Props = {
  fish: CreatedFish[];
  appearance: AquariumCustomization;
  feedSequence: number;
  onClose: () => void;
};

export function MobileAquariumViewer({ fish, appearance, feedSequence, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = containerRef.current;

    if (!element) return;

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
    <div ref={containerRef} className="mobile-aquarium-viewer">
      <button
        type="button"
        className="mobile-aquarium-viewer__close"
        onClick={handleClose}
        aria-label="Close aquarium viewer"
      >
        ✕
      </button>

      <div className="mobile-aquarium-viewer__scene">
        <ThreeAquariumView
          createdFish={fish}
          appearance={appearance}
          feedSequence={feedSequence}
          interactive={false}
          showDebugStats={false}
        />
      </div>
    </div>
  );
}
