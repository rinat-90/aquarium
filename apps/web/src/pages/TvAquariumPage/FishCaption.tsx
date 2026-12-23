import { useEffect, useState } from 'react';

import { fishCredit } from '../../lib/fish-credit';
import type { CreatedFish } from '../../types/fish';
import './FishCaption.css';

/** The name of the fish that is being introduced, and who made it. */
export function FishCaption({ fish }: { fish: CreatedFish | null }) {
  // Keeps the words on screen while they fade out.
  const [shown, setShown] = useState(fish);
  useEffect(() => {
    if (fish) setShown(fish);
  }, [fish]);

  const credit = shown && fishCredit(shown);

  return (
    <div className={`fish-caption${fish ? ' is-visible' : ''}`} role="status">
      {shown && (
        <>
          <strong>{shown.name}</strong>
          {credit && <span>{credit}</span>}
        </>
      )}
    </div>
  );
}
