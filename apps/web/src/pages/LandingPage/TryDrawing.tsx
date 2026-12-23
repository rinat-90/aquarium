import { useEffect } from 'react';
import { AQUARIUM_CAPACITY } from '@aquarium/aquarium-engine/capacity';
import { FishDrawingCanvas } from '../../components/FishDrawing/FishDrawingCanvas';
import { Icon } from '../../components/ui/Icon';
import { forgetDrawingDraft } from '../../lib/drawing-draft';
import type { FirstFish } from '../../lib/first-fish';
import '../DrawFishPage/DrawFishPage.css';

type Props = { onBack: () => void; onDone: (fish: FirstFish) => void };

/** The same drawing page as in the app, before there is an account. */
export function TryDrawing({ onBack, onDone }: Props) {
  useEffect(() => {
    window.scrollTo(0, 0);
    // The aquarium with the new fish is at the top too.
    return () => window.scrollTo(0, 0);
  }, []);

  return (
    <main className="fish-studio">
      <header className="ui-page-bar">
        <button type="button" className="ui-icon-button" onClick={onBack} aria-label="Back">
          <Icon name="back" />
        </button>
        <h1>Draw a fish</h1>
      </header>
      <div className="fish-studio__content">
        <FishDrawingCanvas
          mode="draw"
          remainingCapacity={AQUARIUM_CAPACITY}
          askName
          keepDraft
          onDone={(creation) => {
            if (creation.type !== 'drawn') return;
            forgetDrawingDraft();
            onDone(creation);
          }}
        />
      </div>
    </main>
  );
}
