import { lazy, Suspense, useEffect, useRef, useState } from 'react';

import { ModelSprite } from '../../components/AquariumWindow/FishSprite';
import { toFishSpecies } from '../../config/fishSpecies';
import { mapApiFish, type GetTexture, type VisibleFish } from '../../lib/mapApiFish';
import type { CreatedFish } from '../../types/fish';
import { Skeleton } from '../../components/ui/Skeleton';

// Only a painted 3D fish needs the 3D code. Most albums open without it.
const PaintedFish = lazy(() =>
  import('../../components/FishPanel/FishListThumbnail').then((module) => ({
    default: module.FishListThumbnail,
  })),
);

type AlbumPictureProps = {
  fish: VisibleFish;
  /** Where the drawing comes from, if it is not the person's own. */
  getTexture?: GetTexture;
};

/** One fish on a sheet of paper. Its drawing is downloaded when it comes into view. */
export function AlbumPicture({ fish, getTexture }: AlbumPictureProps) {
  const sheetRef = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  const [loaded, setLoaded] = useState<CreatedFish | null>(null);
  const [missing, setMissing] = useState(fish.species === 'drawn' && !fish.paintKey);

  const needsDownload = Boolean(fish.paintKey);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!needsDownload || !sheet) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [needsDownload]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    mapApiFish(fish, getTexture).then(
      (result) => {
        if (!cancelled) setLoaded(result);
      },
      (error: unknown) => {
        console.warn('Could not load a drawing for the album:', error);
        if (!cancelled) setMissing(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fish, getTexture, inView]);

  return (
    <span ref={sheetRef} className="album-sheet">
      {missing ? (
        <span className="album-sheet__missing">This picture could not be loaded</span>
      ) : loaded?.type === 'drawn' ? (
        <img src={loaded.image} alt="" />
      ) : loaded ? (
        <Suspense fallback={<Skeleton shape="paper" className="album-sheet__loading" />}>
          <PaintedFish
            species={toFishSpecies(loaded.model)}
            bodyColor={loaded.bodyColor}
            finColor={loaded.finColor}
            paintImage={loaded.paintImage}
          />
        </Suspense>
      ) : needsDownload ? (
        <Skeleton shape="paper" className="album-sheet__loading" />
      ) : (
        <span className="album-sheet__model">
          <ModelSprite
            species={toFishSpecies(fish.species)}
            bodyColor={fish.bodyColor}
            finColor={fish.finColor}
          />
        </span>
      )}
    </span>
  );
}
