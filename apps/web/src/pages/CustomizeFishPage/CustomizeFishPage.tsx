import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import type { Pack } from '@aquarium/aquarium-engine/packs';
import { toFishSpecies } from '../../config/fishSpecies';
import { keepTrial, readPackReturn, readTrial, withoutPackReturn } from '../../lib/pack-trial';
import { PackWindow } from '../../components/PackWindow/PackWindow';
import { usePacks } from '../../lib/packs-api';
import {
  FishDrawingCanvas,
  type FishCreation,
} from '../../components/FishDrawing/FishDrawingCanvas';

import { fishApi, type ApiFish } from '../../lib/aquarium-api';
import { AQUARIUM_CAPACITY, createFish } from '../../lib/create-fish';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { finishFirstFish } from '../../lib/finish-first-fish';

import { loadFish3DPreview } from '../../components/Fish3D/load-fish-3d-preview';
import { Icon } from '../../components/ui/Icon';
import { FishEditorSkeleton } from '../../components/skeletons/PageSkeletons';
import '../../components/ui/ui.css';
import '../DrawFishPage/DrawFishPage.css';

// This page always needs it, so fetch it together with the page.
void loadFish3DPreview().catch(() => undefined);

export function CustomizeFishPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const aquariumId = searchParams.get('aquariumId');

  const [fish, setFish] = useState<ApiFish[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const savingRef = useRef(false);

  const [started, setStarted] = useState(false);
  const packs = usePacks();
  // Stripe and Google bring the person back to the pack they were getting.
  const [cameBack] = useState(() => readPackReturn(searchParams));
  const [startFish] = useState(() => {
    if (!cameBack.pack) return undefined;
    const { fish: tried } = readTrial(aquariumId);
    return tried && { ...tried, model: toFishSpecies(tried.model) };
  });
  const [shownPack, setShownPack] = useState<Pack | null>(cameBack.pack ?? null);
  useUnsavedChanges(started && !saving && !shownPack);

  useEffect(() => {
    let cancelled = false;

    setFish([]);
    setError(null);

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

        setError(err instanceof Error ? err.message : 'Failed to load aquarium fish');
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
    if (!aquariumId || savingRef.current) return;

    if (creation.type !== '3d') {
      setError('Please create a 3D fish on this page.');
      return;
    }

    const cost = creation.size * creation.size;

    if (usedCapacity + cost > AQUARIUM_CAPACITY + 0.0001) {
      setError('Not enough space in this aquarium.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);

    try {
      await createFish(aquariumId, creation, fish.length);

      navigate(await finishFirstFish(aquariumId), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create fish');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!aquariumId) {
    return (
      <main className="fish-studio">
        <div className="fish-studio__empty">
          <h1>No aquarium selected</h1>
          <p>Please select an aquarium before creating a fish.</p>

          <button
            type="button"
            className="ui-button ui-button--primary"
            onClick={() => navigate('/aquariums')}
          >
            My aquariums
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
          aria-label="Back"
        >
          <Icon name="back" />
        </button>
        <h1>Paint a 3D fish</h1>
      </header>

      {error && (
        <div role="alert" className="fish-studio__error">
          {error}
        </div>
      )}

      {loading ? (
        <FishEditorSkeleton mode="color-3d" />
      ) : error && fish.length === 0 ? (
        <div className="fish-studio__empty">
          <p>Couldn't check how much room the aquarium has.</p>

          <button
            type="button"
            className="ui-button ui-button--primary"
            onClick={() => window.location.reload()}
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="fish-studio__content">
          <div className="fish-studio__editor">
            <FishDrawingCanvas
              mode="color-3d"
              remainingCapacity={remainingCapacity}
              askName
              onStarted3D={() => setStarted(true)}
              onDone={handleDone}
              startFish={startFish}
              packs={
                packs.open
                  ? {
                      owned: packs.owned,
                      onSeePack: (pack, tried) => {
                        keepTrial({ aquariumId, fish: tried });
                        setShownPack(pack);
                      },
                    }
                  : undefined
              }
            />

            {saving && (
              <div className="fish-studio__saving" role="status">
                Saving your fish…
              </div>
            )}
          </div>
        </div>
      )}

      {shownPack && packs.open && (
        <PackWindow
          pack={shownPack}
          returnTo={`/fish/create/3d?${new URLSearchParams({ aquariumId, pack: shownPack.id })}`}
          cameBack={searchParams.has('pack') ? readPackReturn(searchParams) : null}
          onGot={packs.refresh}
          onClose={() => {
            setShownPack(null);
            setSearchParams(withoutPackReturn(searchParams), { replace: true });
          }}
        />
      )}
    </main>
  );
}
