import { useEffect, useState } from 'react';

import { fishCredit } from '../../lib/fish-credit';
import type { CreatedFish } from '../../types/fish';
import './FishCaption.css';

export type Caption = { title: string; text: string };

type Props = {
  /** The fish that is being introduced. Its name and who made it come before any news. */
  fish: CreatedFish | null;
  news?: Caption | null;
};

export function FishCaption({ fish, news = null }: Props) {
  const title = fish?.name ?? news?.title ?? null;
  const text = fish ? fishCredit(fish) : (news?.text ?? null);

  // Keeps the words on screen while they fade out.
  const [shown, setShown] = useState({ title, text });
  useEffect(() => {
    if (title !== null) setShown({ title, text });
  }, [title, text]);

  return (
    <div className={`fish-caption${title !== null ? ' is-visible' : ''}`} role="status">
      {shown.title !== null && (
        <>
          <strong>{shown.title}</strong>
          {shown.text && <span>{shown.text}</span>}
        </>
      )}
    </div>
  );
}
