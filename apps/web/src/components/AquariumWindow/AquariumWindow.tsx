import type { CSSProperties, ReactNode } from 'react';
import { growthScale } from '@aquarium/aquarium-engine/growth';
import type { ApiAquarium } from '../../lib/aquarium-api';
import { aquariumScene } from './aquariumScene';
import { FishSprite } from './FishSprite';
import './AquariumWindow.css';

/** Where each fish swims, in open water above the scenery, and which way it faces. */
const PLACES = [
  { left: 17, top: 30, scale: 1, flip: false },
  { left: 62, top: 40, scale: 0.85, flip: true },
  { left: 43, top: 15, scale: 0.7, flip: false },
  { left: 32, top: 50, scale: 0.75, flip: true },
  { left: 78, top: 18, scale: 0.65, flip: true },
];

type Props = {
  aquarium: Pick<ApiAquarium, 'appearance' | 'themeId' | 'fish'>;
  /** Roughly how wide it is shown, as an img `sizes` value. */
  sizes: string;
  eager?: boolean;
  /** Shown over the still picture. */
  children?: ReactNode;
};

/** A still look into an aquarium: its scenery and its own fish. */
export function AquariumWindow({ aquarium, sizes, eager = false, children }: Props) {
  const scene = aquariumScene(aquarium);

  return (
    <span className="aquarium-window">
      {scene && (
        <img
          className="aquarium-window__scene"
          src={scene.small}
          srcSet={`${scene.small} 480w, ${scene.large} 1440w`}
          sizes={sizes}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
        />
      )}
      {aquarium.fish.slice(0, PLACES.length).map((fish, index) => {
        const place = PLACES[index];
        const grownUp = 15 * place.scale * Math.min(1.3, Math.max(0.7, fish.size));
        const width = grownUp * growthScale(fish.meals);
        const style: CSSProperties = {
          left: `${place.left}%`,
          top: `${place.top}%`,
          width: `${width}%`,
          transform: `translate(-50%, -50%)${place.flip ? ' scaleX(-1)' : ''}`,
        };
        return <FishSprite key={fish.id} fish={fish} style={style} />;
      })}
      {children}
    </span>
  );
}
