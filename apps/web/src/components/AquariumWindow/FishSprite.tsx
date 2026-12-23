import { useEffect, useState, type CSSProperties } from 'react';
import { fishApi, type ApiFish } from '../../lib/aquarium-api';
import { loadFishTexture } from '../../lib/fishTextures';

const VALID_COLOR = /^#[\da-fA-F]{6}$/;

type Props = {
  fish: Pick<
    ApiFish,
    'id' | 'species' | 'bodyColor' | 'finColor' | 'paintKey' | 'size' | 'headDirection'
  >;
  style?: CSSProperties;
};

function DrawnFish({ fish, style }: Props) {
  const [image, setImage] = useState<string | null>(null);
  const { id, paintKey } = fish;

  useEffect(() => {
    if (!paintKey) return;
    let cancelled = false;
    // The aquarium page reuses this download when the person opens it.
    loadFishTexture(paintKey, () => fishApi.getTexture(id))
      .then((loaded) => {
        if (!cancelled) setImage(loaded);
      })
      // The picture is decoration here; the aquarium page reports real problems.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, paintKey]);

  if (!image) return null;

  return (
    <span className="fish-sprite" style={style} aria-hidden="true">
      <img src={image} alt="" className={fish.headDirection === 'left' ? 'is-mirrored' : ''} />
    </span>
  );
}

/** A still fish, facing right: the person's own drawing, or a 3D fish in its colors. */
export function FishSprite({ fish, style }: Props) {
  if (fish.species === 'drawn') return <DrawnFish fish={fish} style={style} />;

  const base = `/fish-sprites/${fish.species}`;
  // A guppy's tail keeps its own pattern.
  const parts =
    fish.species === 'guppy'
      ? ([['body', fish.bodyColor]] as const)
      : ([
          ['body', fish.bodyColor],
          ['fins', fish.finColor],
        ] as const);

  return (
    <span className="fish-sprite" style={style} aria-hidden="true">
      <img src={`${base}.webp`} alt="" />
      {parts.map(([part, color]) => {
        const mask = `url(${base}-${part}.webp) center / 100% 100% no-repeat`;
        return (
          <span
            key={part}
            className="fish-sprite__tint"
            style={{
              background: VALID_COLOR.test(color) ? color : '#f9c34b',
              WebkitMask: mask,
              mask,
            }}
          />
        );
      })}
    </span>
  );
}
