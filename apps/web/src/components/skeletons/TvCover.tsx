import { useState } from 'react';
import './TvCover.css';

/** From left to right: where it rises, its size, how long it takes, and its head start. */
const BUBBLES = [
  { left: 8, size: 14, seconds: 9, start: 2 },
  { left: 17, size: 26, seconds: 12, start: 8 },
  { left: 29, size: 10, seconds: 8, start: 5 },
  { left: 41, size: 18, seconds: 11, start: 1 },
  { left: 52, size: 30, seconds: 13, start: 10 },
  { left: 61, size: 12, seconds: 8, start: 3 },
  { left: 73, size: 22, seconds: 10, start: 7 },
  { left: 84, size: 16, seconds: 9, start: 0 },
  { left: 93, size: 24, seconds: 12, start: 5 },
];

type TvCoverProps = {
  /** Fades away once this is false. */
  visible?: boolean;
  /** Under the water, for a wait of several seconds. */
  text?: string;
};

/**
 * Calm water in front of an aquarium that is still being made. Only `transform`
 * and `opacity` move, so the bubbles keep rising while the page is busy.
 */
export function TvCover({ visible = true, text }: TvCoverProps) {
  const [gone, setGone] = useState(!visible);
  if (visible && gone) setGone(false);

  // The page's code and the aquarium load one after the other, each with its own
  // cover. Counting from when the page opened, the second one takes over unseen.
  const [openFor] = useState(() => performance.now() / 1000);

  if (gone) return null;

  return (
    <div
      className={`tv-cover${visible ? '' : ' tv-cover--leaving'}`}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && !visible) setGone(true);
      }}
    >
      {BUBBLES.map(({ left, size, seconds, start }) => (
        <span
          key={left}
          className="tv-cover__bubble"
          aria-hidden="true"
          style={{
            left: `${left}%`,
            width: size,
            height: size,
            animationDuration: `${seconds}s`,
            animationDelay: `${-(openFor + start)}s`,
          }}
        />
      ))}
      <p className={text ? 'tv-cover__text' : 'ui-visually-hidden'} role="status">
        {visible && (text ?? 'Loading the aquarium…')}
      </p>
    </div>
  );
}
