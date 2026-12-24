import { useEffect, useRef, useState } from 'react';

import { growthNews } from '../../lib/fish-life';
import type { CreatedFish } from '../../types/fish';
import type { Caption } from './FishCaption';

/** The fish eat and grow first. */
const NEWS_DELAY_MS = 5_000;
const NEWS_MS = 6_000;

/** Tells the room when a fish has reached a new stage. */
export function useGrowthNews(fish: CreatedFish[], aquariumId: string | null): Caption | null {
  const [news, setNews] = useState<Caption | null>(null);
  const seen = useRef<{ aquariumId: string; fish: CreatedFish[] } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const before = seen.current;
    seen.current = aquariumId === null ? null : { aquariumId, fish };
    if (before?.aquariumId === aquariumId) {
      const next = growthNews(before!.fish, fish);
      if (!next) return;
      timers.current.forEach(clearTimeout);
      timers.current = [
        setTimeout(() => setNews(next), NEWS_DELAY_MS),
        setTimeout(() => setNews(null), NEWS_DELAY_MS + NEWS_MS),
      ];
      return;
    }
    // Another aquarium, or none: its news is not for this picture.
    timers.current.forEach(clearTimeout);
    setNews(null);
  }, [fish, aquariumId]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return news;
}
