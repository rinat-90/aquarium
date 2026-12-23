import { useEffect, useMemo, useState } from 'react';
import { ThreeAquariumView } from '../../components/Aquarium3D/ThreeAquariumView';
import { DEFAULT_AQUARIUM_CUSTOMIZATION } from '../../features/aquarium-customization/types';
import type { ApiAquarium } from '../../lib/aquarium-api';
import { mapAquariumFish } from '../../lib/mapApiFish';
import type { CreatedFish } from '../../types/fish';

type Props = {
  aquarium: ApiAquarium;
  onLastFrame: (canvas: HTMLCanvasElement) => void;
  onGiveUp: () => void;
};

/** The real aquarium inside a card. It fades in over the still picture. */
export function LiveAquarium({ aquarium, onLastFrame, onGiveUp }: Props) {
  const [fish, setFish] = useState<CreatedFish[] | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // The aquarium page reuses these drawings when the person opens it.
    void mapAquariumFish(aquarium.fish).then((mapped) => {
      if (!cancelled) setFish(mapped);
    });
    return () => {
      cancelled = true;
    };
  }, [aquarium.fish]);

  const appearance = useMemo(
    () => ({ ...DEFAULT_AQUARIUM_CUSTOMIZATION, ...(aquarium.appearance ?? {}) }),
    [aquarium.appearance],
  );

  if (!fish) return null;

  return (
    <span className={`aquarium-card__live-view${ready ? ' is-ready' : ''}`} aria-hidden="true">
      <ThreeAquariumView
        createdFish={fish}
        appearance={appearance}
        embedded
        interactive={false}
        showDebugStats={false}
        preview={{ onReady: () => setReady(true), onLastFrame, onGiveUp }}
      />
    </span>
  );
}
