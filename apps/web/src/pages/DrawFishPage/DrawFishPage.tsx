import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import {
  FishDrawingCanvas,
  type FishCreation,
} from '../../components/FishDrawing/FishDrawingCanvas';

import { fishApi, type ApiFish } from '../../lib/aquarium-api';
import { AQUARIUM_CAPACITY, createFish } from '../../lib/create-fish';
import { findFishTemplate } from '../../lib/image-processing/fishTemplateRegistry';
import { forgetDrawingDraft } from '../../lib/drawing-draft';
import { finishFirstFish } from '../../lib/finish-first-fish';

import { Icon } from '../../components/ui/Icon';
import { FishEditorSkeleton } from '../../components/skeletons/PageSkeletons';
import { errorText, t } from '../../i18n';
import '../../components/ui/ui.css';
import './DrawFishPage.css';

export function DrawFishPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const aquariumId = searchParams.get('aquariumId');

  const [fish, setFish] = useState<ApiFish[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    setFish([]);
    setLoadError(null);
    setSaveError(null);

    if (!aquariumId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    async function loadFish() {
      try {
        const items = await fishApi.list();

        if (cancelled) return;

        setFish(items.filter((item) => item.aquariumId === aquariumId));
      } catch (err) {
        if (cancelled) return;

        setLoadError(errorText(err, t('Failed to load aquarium fish')));
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadFish();

    return () => {
      cancelled = true;
    };
  }, [aquariumId]);

  const usedCapacity = fish.reduce((total, item) => total + item.size * item.size, 0);

  const remainingCapacity = Math.max(0, AQUARIUM_CAPACITY - usedCapacity);

  const handleBack = () => {
    if (savingRef.current) return;

    navigate(
      aquariumId ? `/fish/create?aquariumId=${encodeURIComponent(aquariumId)}` : '/aquariums',
    );
  };

  const handleDone = async (creation: FishCreation) => {
    if (!aquariumId || savingRef.current || loading || loadError) {
      return;
    }

    if (creation.type !== 'drawn') {
      setSaveError(t('Please draw a fish on this page.'));
      return;
    }

    const cost = creation.size * creation.size;

    if (usedCapacity + cost > AQUARIUM_CAPACITY + 0.0001) {
      setSaveError(t('Not enough space in this aquarium.'));
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveError(null);

    try {
      await createFish(aquariumId, creation, fish.length);
      forgetDrawingDraft();

      navigate(await finishFirstFish(aquariumId), { replace: true });
    } catch (err) {
      setSaveError(errorText(err, t('Failed to create fish')));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!aquariumId) {
    return (
      <main className="fish-studio">
        <div className="fish-studio__empty">
          <h1>{t('No aquarium selected')}</h1>
          <p>{t('Please select an aquarium before creating a fish.')}</p>

          <button
            type="button"
            className="ui-button ui-button--primary"
            onClick={() => navigate('/aquariums')}
          >
            {t('My aquariums')}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="fish-studio">
      <header className="ui-page-bar">
        <button
          type="button"
          className="ui-icon-button"
          onClick={handleBack}
          disabled={saving}
          aria-label={t('Back')}
        >
          <Icon name="back" />
        </button>
        <h1>{t('Draw a fish')}</h1>
      </header>

      {loadError && (
        <div role="alert" className="fish-studio__error">
          {loadError}
        </div>
      )}

      {saveError && (
        <div role="alert" className="fish-studio__error">
          {saveError}
        </div>
      )}

      {loading ? (
        <FishEditorSkeleton />
      ) : loadError ? (
        <div className="fish-studio__empty">
          <p>{t("Couldn't check how much room the aquarium has.")}</p>

          <button
            type="button"
            className="ui-button ui-button--primary"
            onClick={() => window.location.reload()}
          >
            {t('Retry')}
          </button>
        </div>
      ) : (
        <div className="fish-studio__content">
          <FishDrawingCanvas
            mode="draw"
            remainingCapacity={remainingCapacity}
            askName
            keepDraft
            startPage={findFishTemplate(searchParams.get('page'))?.id}
            onDone={handleDone}
          />

          {saving && (
            <div className="fish-studio__saving" role="status">
              {t('Saving your fish…')}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
