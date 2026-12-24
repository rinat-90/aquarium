import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { AQUARIUM_CAPACITY, fishSpace } from '@aquarium/aquarium-engine/capacity';

import { ThreeAquariumView } from '../../components/Aquarium3D/ThreeAquariumView';
import {
  FishDrawingCanvas,
  type FishCreation,
} from '../../components/FishDrawing/FishDrawingCanvas';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { useGuestAquarium } from '../../hooks/useGuestAquarium';
import { forgetDrawingDraft } from '../../lib/drawing-draft';
import { guestApi } from '../../lib/guest-api';
import { reportError } from '../../lib/report-error';
import { countStep } from '../../lib/visit-counts';
import { SceneSkeleton } from '../../components/skeletons/PageSkeletons';
import { errorText, t } from '../../i18n';
import '../DrawFishPage/DrawFishPage.css';
import './GuestPage.css';

/** The smallest fish the editor can make. */
const SMALLEST_FISH = 0.6;
const WELCOME_MS = 7000;

/** What a guest gets after scanning the code on the TV. No account, no settings. */
export function GuestPage() {
  const { code = '' } = useParams<{ code: string }>();
  const { aquarium, closed, failed, retry, feedSequence, viewRef, sendTouch } =
    useGuestAquarium(code);

  // In the address, so that Back on a phone leaves the drawing, not the aquarium.
  const [searchParams, setSearchParams] = useSearchParams();
  const drawing = searchParams.has('draw');

  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [addedName, setAddedName] = useState<string | null>(null);

  useEffect(() => {
    if (!addedName) return;
    const timer = window.setTimeout(() => setAddedName(null), WELCOME_MS);
    return () => window.clearTimeout(timer);
  }, [addedName]);

  if (closed) {
    return (
      <main className="guest-page__message">
        <h1>{t('This aquarium is closed to guests')}</h1>
        <p>{t('Ask its owner to let guests in, then scan the new code.')}</p>
      </main>
    );
  }

  if (failed) {
    return (
      <main className="guest-page__message">
        <h1>{t("The aquarium didn't load")}</h1>
        <p>{t('Check your connection and try again.')}</p>
        <Button onClick={retry}>{t('Try again')}</Button>
      </main>
    );
  }

  if (!aquarium) {
    return <SceneSkeleton over="guest" />;
  }

  if (aquarium.isOwner) return <Navigate to={`/aquariums/${aquarium.id}?watch=1`} replace />;

  const used = aquarium.fish.reduce((total, fish) => total + fishSpace(fish.size), 0);
  const remainingCapacity = Math.max(0, AQUARIUM_CAPACITY - used);
  const full = remainingCapacity < fishSpace(SMALLEST_FISH);

  const closeDrawing = () => {
    setSaveError(null);
    setSearchParams({}, { replace: true });
  };

  const handleDone = async (creation: FishCreation) => {
    if (savingRef.current || creation.type !== 'drawn') return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      setAddedName(await guestApi.addFish(code, creation, aquarium.fish.length));
      countStep('fish');
      forgetDrawingDraft();
      closeDrawing();
    } catch (error) {
      reportError(error);
      setSaveError(errorText(error, t("Your fish wasn't saved. Try again.")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (drawing) {
    return (
      <main className="fish-studio">
        <header className="ui-page-bar">
          <button
            type="button"
            className="ui-icon-button"
            onClick={closeDrawing}
            disabled={saving}
            aria-label={t('Back to the aquarium')}
          >
            <Icon name="back" />
          </button>
          <h1>{t('Draw a fish')}</h1>
        </header>

        {saveError && (
          <div role="alert" className="fish-studio__error">
            {saveError}
          </div>
        )}

        <div className="fish-studio__content">
          <FishDrawingCanvas
            mode="draw"
            remainingCapacity={remainingCapacity}
            askName
            keepDraft
            onDone={(creation) => void handleDone(creation)}
          />
          {saving && (
            <div className="fish-studio__saving" role="status">
              {t('Saving your fish…')}
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="guest-page">
      <ThreeAquariumView
        ref={viewRef}
        createdFish={aquarium.fish}
        aquariumId={aquarium.id}
        appearance={aquarium.appearance}
        evening={aquarium.eveningMode}
        feedSequence={feedSequence}
        onTouch={(touch) => {
          setTouched(true);
          sendTouch(touch);
        }}
        showDebugStats={false}
      />

      <h1 className="guest-page__name">{aquarium.name}</h1>

      <div className="guest-page__actions">
        {addedName ? (
          <p role="status">{t('{name} is on the way. Watch the TV!', { name: addedName })}</p>
        ) : full ? (
          <p>{t('This aquarium is full. Ask its owner to make room for your fish.')}</p>
        ) : (
          !touched &&
          aquarium.fish.length > 0 && <p>{t('Tap the water to feed. Tap a fish to say hello.')}</p>
        )}
        <Button disabled={full} onClick={() => setSearchParams({ draw: '1' })}>
          <Icon name="brush" />
          {t('Draw a fish')}
        </Button>
      </div>
    </main>
  );
}
