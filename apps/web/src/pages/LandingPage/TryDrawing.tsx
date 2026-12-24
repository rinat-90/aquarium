import { useEffect } from 'react';
import { AQUARIUM_CAPACITY } from '@aquarium/aquarium-engine/capacity';
import { FishDrawingCanvas } from '../../components/FishDrawing/FishDrawingCanvas';
import { Icon } from '../../components/ui/Icon';
import { forgetDrawingDraft } from '../../lib/drawing-draft';
import type { FishTemplateId } from '../../lib/image-processing/fishTemplateRegistry';
import type { FirstFish } from '../../lib/first-fish';
import { t } from '../../i18n';
import '../DrawFishPage/DrawFishPage.css';

type Props = {
  onBack: () => void;
  onDone: (fish: FirstFish) => void;
  title?: string;
  /** The coloring page to start with. */
  startPage?: FishTemplateId;
};

/** The same drawing page as in the app, before there is an account. */
export function TryDrawing({ onBack, onDone, title = t('Draw a fish'), startPage }: Props) {
  useEffect(() => {
    window.scrollTo(0, 0);
    // The aquarium with the new fish is at the top too.
    return () => window.scrollTo(0, 0);
  }, []);

  return (
    <main className="fish-studio">
      <header className="ui-page-bar">
        <button type="button" className="ui-icon-button" onClick={onBack} aria-label={t('Back')}>
          <Icon name="back" />
        </button>
        <h1>{title}</h1>
      </header>
      <div className="fish-studio__content">
        <FishDrawingCanvas
          mode="draw"
          remainingCapacity={AQUARIUM_CAPACITY}
          askName
          keepDraft
          startPage={startPage}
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
