import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import type { CreatedFish } from '../../types/fish';
import type { ApiAquarium } from '../../lib/aquarium-api';
import type { FishSpecies } from '../Fish3D/createFishModel';
import { Fish3DPreview } from '../Fish3D/Fish3DPreview';
import { Button } from '../ui/Button';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { FishListThumbnail } from './FishListThumbnail';

import { FISH_NAME_MAX_LENGTH } from '../../lib/fish-name';
import './FishPanel.css';

type FishPanelProps = {
  open: boolean;
  fish: CreatedFish[];
  selectedFishId: string | null;
  onSelectFish: (id: string | null) => void;
  onClose: () => void;
  onAddFish: () => void;
  onRename: (id: string, name: string) => Promise<void>;
  onRelease: (id: string) => Promise<void>;
  onMove: (id: string, aquariumId: string) => Promise<void>;
  aquariums: ApiAquarium[];
  currentAquariumId: string;
};

function getFishType(fish: CreatedFish): string {
  if (fish.type === 'drawn') return 'Hand-drawn';

  switch (fish.model) {
    case 'angelfish':
      return 'Angelfish';
    case 'guppy':
      return 'Guppy';
    case 'finny':
      return 'Clownfish';
    default:
      return 'Classic';
  }
}

function getPreviewSpecies(fish: CreatedFish): FishSpecies {
  if (fish.type !== '3d') return 'classic';

  switch (fish.model) {
    case 'angelfish':
    case 'guppy':
    case 'finny':
      return fish.model;
    default:
      return 'classic';
  }
}

function FishPreview({ fish, large = false }: { fish: CreatedFish; large?: boolean }) {
  return (
    <div className={`fish-panel__avatar ${large ? 'fish-panel__avatar--large' : ''}`}>
      {fish.type === 'drawn' ? (
        <img src={fish.image} alt={fish.name} className="fish-panel__image" />
      ) : large ? (
        <Fish3DPreview
          key={`${fish.id}-${fish.model}`}
          species={getPreviewSpecies(fish)}
          bodyColor={fish.bodyColor}
          finColor={fish.finColor}
          paintImage={fish.paintImage}
          size={fish.size}
          height={160}
          editable={false}
        />
      ) : (
        <FishListThumbnail
          species={getPreviewSpecies(fish)}
          bodyColor={fish.bodyColor}
          finColor={fish.finColor}
          paintImage={fish.paintImage}
          size={fish.size}
        />
      )}
    </div>
  );
}

type FishDetailsProps = {
  fish: CreatedFish;
  aquariums: ApiAquarium[];
  currentAquariumId: string;
  onBack: () => void;
  onRename: FishPanelProps['onRename'];
  onMove: FishPanelProps['onMove'];
  onRelease: FishPanelProps['onRelease'];
};

function FishDetails({
  fish,
  aquariums,
  currentAquariumId,
  onBack,
  onRename,
  onMove,
  onRelease,
}: FishDetailsProps) {
  const [name, setName] = useState(fish.name);
  const [destinationId, setDestinationId] = useState('');
  const [confirmingRelease, setConfirmingRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const destinations = aquariums.filter((aquarium) => aquarium.id !== currentAquariumId);

  useEffect(() => {
    setName(fish.name);
    setDestinationId('');
    setConfirmingRelease(false);
    setError(null);
  }, [fish.id, fish.name, currentAquariumId]);

  const createdDate = new Date(fish.createdAt);

  const formattedDate = Number.isNaN(createdDate.getTime())
    ? ''
    : createdDate.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

  const trimmedName = name.trim();

  const canSaveName = trimmedName.length > 0 && trimmedName !== fish.name && !busy;

  async function handleRename() {
    if (!canSaveName) return;

    setBusy(true);
    setError(null);

    try {
      await onRename(fish.id, trimmedName);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to rename fish.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMove() {
    if (!destinationId || busy) return;

    setBusy(true);
    setError(null);

    try {
      await onMove(fish.id, destinationId);
      onBack();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to move fish.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fish-panel__profile">
      <FishPreview fish={fish} large />
      <p className="fish-panel__made">
        {getFishType(fish)}
        {formattedDate && `, made ${formattedDate}`}
      </p>

      <section className="fish-panel__section">
        <label className="ui-label" htmlFor="fish-panel-name">
          Name
        </label>
        <div className="fish-panel__field">
          <input
            id="fish-panel-name"
            className="ui-input"
            value={name}
            maxLength={FISH_NAME_MAX_LENGTH}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void handleRename();
              }
            }}
          />
          {canSaveName && <Button onClick={() => void handleRename()}>Save</Button>}
        </div>
      </section>

      {destinations.length > 0 && (
        <section className="fish-panel__section">
          <span className="ui-label">Move to another aquarium</span>
          <Select
            ariaLabel="Destination aquarium"
            value={destinationId}
            options={[
              {
                value: '',
                label: 'Choose an aquarium',
              },
              ...destinations.map((aquarium) => ({
                value: aquarium.id,
                label: aquarium.name,
              })),
            ]}
            disabled={busy}
            onChange={(value) => {
              setDestinationId(value);
              setError(null);
            }}
          />
          {destinationId && (
            <Button disabled={busy} onClick={() => void handleMove()}>
              {busy ? 'Moving…' : 'Move fish'}
            </Button>
          )}
        </section>
      )}

      <section className="fish-panel__section">
        <Button variant="danger" disabled={busy} onClick={() => setConfirmingRelease(true)}>
          Release fish
        </Button>
      </section>

      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}

      {confirmingRelease && (
        <ConfirmModal
          title={`Release ${fish.name}?`}
          message="This fish will be gone for good."
          confirmLabel="Release fish"
          onConfirm={() => onRelease(fish.id)}
          onClose={() => setConfirmingRelease(false)}
        />
      )}
    </div>
  );
}

export function FishPanel({
  open,
  fish,
  selectedFishId,
  onSelectFish,
  onClose,
  onAddFish,
  onRename,
  onRelease,
  onMove,
  aquariums,
  currentAquariumId,
}: FishPanelProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const selectedFish = fish.find((item) => item.id === selectedFishId) ?? null;

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;

    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;

      const elements = panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );

      if (!elements?.length) return;

      const first = elements[0];
      const last = elements[elements.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;

      if (previousFocus instanceof HTMLElement) {
        previousFocus.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fish-panel">
      <button
        type="button"
        className="fish-panel__backdrop"
        aria-label="Close fish panel"
        tabIndex={-1}
        onClick={onClose}
      />

      <aside
        ref={panelRef}
        className="fish-panel__sidebar"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="fish-panel__header">
          <div className="fish-panel__heading">
            {selectedFish && (
              <button
                type="button"
                className="ui-icon-button"
                aria-label="Back to fish list"
                onClick={() => onSelectFish(null)}
              >
                <Icon name="back" />
              </button>
            )}

            <h2 id={titleId}>{selectedFish ? selectedFish.name : 'My fish'}</h2>
          </div>

          <button
            ref={closeRef}
            type="button"
            className="ui-icon-button"
            aria-label="Close fish panel"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="fish-panel__body">
          {selectedFish ? (
            <FishDetails
              key={selectedFish.id}
              fish={selectedFish}
              aquariums={aquariums}
              currentAquariumId={currentAquariumId}
              onBack={() => onSelectFish(null)}
              onRename={onRename}
              onMove={onMove}
              onRelease={onRelease}
            />
          ) : fish.length === 0 ? (
            <div className="fish-panel__empty">
              <h3>No fish yet</h3>
              <p>Make a fish and it will swim here.</p>
              <Button onClick={onAddFish}>Make a fish</Button>
            </div>
          ) : (
            <div className="fish-panel__list">
              {fish.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="fish-panel__item"
                  onClick={() => onSelectFish(item.id)}
                >
                  <FishPreview fish={item} />

                  <div className="fish-panel__info">
                    <strong>{item.name}</strong>
                    <span>{getFishType(item)}</span>
                  </div>

                  <Icon name="next" size={18} />
                </button>
              ))}
            </div>
          )}
        </div>

        {!selectedFish && fish.length > 0 && (
          <footer className="fish-panel__footer">
            <Button onClick={onAddFish}>
              <Icon name="plus" size={18} />
              Add fish
            </Button>
          </footer>
        )}
      </aside>
    </div>,
    document.body,
  );
}
