export type CardPlace = { id: string; top: number; bottom: number };

/**
 * Choose the one card that comes alive: the preferred one while it is on
 * screen, otherwise the one closest to the middle of the screen.
 */
export function pickLiveCard(
  cards: readonly CardPlace[],
  screenHeight: number,
  preferredId: string | null,
): string | null {
  const visible = cards.filter(({ top, bottom }) => {
    const shown = Math.min(bottom, screenHeight) - Math.max(top, 0);
    return shown > 0 && shown >= Math.min(bottom - top, screenHeight) / 2;
  });

  if (visible.some((card) => card.id === preferredId)) return preferredId;

  const distance = ({ top, bottom }: CardPlace) => Math.abs((top + bottom - screenHeight) / 2);
  return (
    visible.reduce<CardPlace | null>(
      (closest, card) => (closest && distance(closest) <= distance(card) ? closest : card),
      null,
    )?.id ?? null
  );
}
