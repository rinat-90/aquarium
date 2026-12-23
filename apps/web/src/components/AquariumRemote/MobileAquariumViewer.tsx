import { useEffect } from 'react';

import { ThreeAquariumView } from '../Aquarium3D/ThreeAquariumView';
import type { CreatedFish } from '../../types/fish';
import type { AquariumCustomization } from '../../features/aquarium-customization/types';

import { Icon } from '../ui/Icon';
import './MobileAquariumViewer.css';

type Props = {
  fish: CreatedFish[];
  appearance: AquariumCustomization;
  feedSequence: number;
  onClose: () => void;
};

export function MobileAquariumViewer({ fish, appearance, feedSequence, onClose }: Props) {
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
          interactive={false}
          showDebugStats={false}
        />
      </div>
    </div>
  );
}
