import { useEffect, useRef, useState } from 'react';
import { pickLiveCard } from './pickLiveCard';

/** Let the still pictures appear and settle first. */
const FIRST_DELAY_MS = 700;
/** Do not wake up every card that is scrolled past or crossed by the mouse. */
const SETTLE_DELAY_MS = 250;
/** Moving from one card to the next crosses the gap between them. */
const LEAVE_DELAY_MS = 700;

/**
 * Only one card shows a live aquarium: under the mouse on a computer, or in the
 * middle of the screen on a phone. Cards carry their id in data-aquarium-id.
 */
export function useLiveCard(enabled: boolean) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [liveId, setLiveId] = useState<string | null>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!enabled || !grid) return;

    const hasMouse = window.matchMedia('(hover: hover)').matches;
    let hoveredId: string | null = null;
    let timer = 0;

    const choose = () => {
      const cards = [...grid.querySelectorAll<HTMLElement>('[data-aquarium-id]')].map((card) => {
        const { top, bottom } = card.getBoundingClientRect();
        return { id: card.dataset.aquariumId!, top, bottom };
      });
      // With a mouse, the large first aquarium is alive until another is pointed at.
      const preferredId = hasMouse ? (hoveredId ?? cards[0]?.id ?? null) : null;
      setLiveId(pickLiveCard(cards, window.innerHeight, preferredId));
    };

    const chooseAfter = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(choose, delay);
    };

    const handleMove = () => chooseAfter(SETTLE_DELAY_MS);

    const hover = (id: string | null) => {
      if (id === hoveredId) return;
      hoveredId = id;
      chooseAfter(id ? SETTLE_DELAY_MS : LEAVE_DELAY_MS);
    };

    const handlePointerOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const card = (event.target as Element).closest<HTMLElement>('[data-aquarium-id]');
      hover(card?.dataset.aquariumId ?? null);
    };
    const handlePointerLeave = () => hover(null);

    chooseAfter(FIRST_DELAY_MS);

    grid.addEventListener('pointerover', handlePointerOver);
    grid.addEventListener('pointerleave', handlePointerLeave);
    // The page scrolls inside an element, and scroll events do not bubble.
    document.addEventListener('scroll', handleMove, { capture: true, passive: true });
    window.addEventListener('resize', handleMove);

    return () => {
      window.clearTimeout(timer);
      grid.removeEventListener('pointerover', handlePointerOver);
      grid.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('scroll', handleMove, { capture: true });
      window.removeEventListener('resize', handleMove);
      setLiveId(null);
    };
  }, [enabled]);

  return { gridRef, liveId };
}
