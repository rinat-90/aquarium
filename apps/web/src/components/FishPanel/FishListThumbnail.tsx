import { useEffect, useState } from 'react';

import type { FishSpeciesId } from '../../config/fishSpecies';
import { renderFishPicture } from '../Fish3D/renderFishPicture';
import { Skeleton } from '../ui/Skeleton';

type Props = {
  species: FishSpeciesId;
  bodyColor: string;
  finColor: string;
  paintImage?: string;
  size?: number;
};

// Results are static and cached.
const cache = new Map<string, string>();
const THUMBNAIL_SIZE = 160;

export function FishListThumbnail(props: Props) {
  const { species, bodyColor, finColor, paintImage, size } = props;
  const cacheKey = JSON.stringify([species, bodyColor, finColor, paintImage ?? '', size ?? 1]);
  const [image, setImage] = useState<string | null>(() => cache.get(cacheKey) ?? null);

  useEffect(() => {
    const cached = cache.get(cacheKey);
    if (cached) {
      setImage(cached);
      return;
    }

    // Defer rendering until the row has mounted; never run an animation loop.
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      if (cancelled) return;
      renderFishPicture({ species, bodyColor, finColor, paintImage, size }, THUMBNAIL_SIZE).then(
        (canvas) => {
          const result = canvas.toDataURL('image/png');
          cache.set(cacheKey, result);
          if (!cancelled) setImage(result);
        },
        (error: unknown) => console.warn('Unable to render fish list thumbnail', error),
      );
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [cacheKey, species, bodyColor, finColor, paintImage, size]);

  return image ? (
    <img className="fish-panel__image" src={image} alt="" aria-hidden="true" />
  ) : (
    <Skeleton shape="round" className="fish-panel__thumbnail-placeholder" />
  );
}
