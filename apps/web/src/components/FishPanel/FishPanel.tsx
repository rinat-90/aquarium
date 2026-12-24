import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';

import type { CreatedFish } from '../../types/fish';
import type { ApiAquarium } from '../../lib/aquarium-api';
import { FISH_SPECIES, toFishSpecies } from '../../config/fishSpecies';
import { FishLife } from '../FishLife/FishLife';
import { Fish3DPreview } from '../Fish3D/Fish3DPreview';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { loadShareFishDialog } from '../ShareFish/load-share-fish-dialog';
import { FishListThumbnail } from './FishListThumbnail';

import { fishCredit } from '../../lib/fish-credit';
import { FISH_NAME_MAX_LENGTH } from '../../lib/fish-name';
import { errorText, formatDate, t } from '../../i18n';
import { rich } from '../../i18n/rich';
import './FishPanel.css';

const ShareFishDialog = lazy(loadShareFishDialog);

type FishPanelProps = {
  open: boolean;
  fish: CreatedFish[];
  selectedFishId: string | null;
  onSelectFish: (id: string | null) => void;
  onClose: () => void;
  onAddFish: () => void;
  onUpdate: (id: string, changes: { name: string } | { artist: string | null }) => Promise<void>;
  onMoveToAlbum: (id: string) => Promise<void>;
  onMove: (id: string, aquariumId: string) => Promise<void>;
  aquariums: ApiAquarium[];
  currentAquariumId: string;
};

function getFishType(fish: CreatedFish): string {
  if (fish.type === 'drawn') return fishCredit(fish) ?? t('Hand-drawn');

  return t(FISH_SPECIES[toFishSpecies(fish.model)].name);
}

function FishPreview({ fish, large = false }: { fish: CreatedFish; large?: boolean }) {
  return (
    <div className={`fish-panel__avatar ${large ? 'fish-panel__avatar--large' : ''}`}>
      {fish.type === 'drawn' ? (
        <img src={fish.image} alt={fish.name} className="fish-panel__image" />
      ) : large ? (
        <Fish3DPreview
          key={`${fish.id}-${fish.model}`}
          species={toFishSpecies(fish.model)}
          bodyColor={fish.bodyColor}
          finColor={fish.finColor}
          paintImage={fish.paintImage}
          size={fish.size}
          height={160}
          editable={false}
        />
      ) : (
        <FishListThumbnail
          species={toFishSpecies(fish.model)}
          bodyColor={fish.bodyColor}
          finColor={fish.finColor}
          paintImage={fish.paintImage}
          size={fish.size}
        />
      )}
    </div>
  );
}

type NameFieldProps = {
  label: string;
  value: string;
  required?: boolean;
  busy: boolean;
  onSave: (value: string) => void;
};

/** A saved name. The button appears once there is something to save. */
function NameField({ label, value, required = false, busy, onSave }: NameFieldProps) {
  const id = useId();
  const [text, setText] = useState(value);
  const typed = text.trim();
  const canSave = typed !== value && (typed !== '' || !required) && !busy;

  return (
    <section className="fish-panel__section">
      <label className="ui-label" htmlFor={id}>
        {label}
      </label>
      <div className="fish-panel__field">
        <input
          id={id}
          className="ui-input"
          value={text}
          maxLength={FISH_NAME_MAX_LENGTH}
          autoComplete="off"
          disabled={busy}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && canSave) onSave(typed);
          }}
        />
        {canSave && <Button onClick={() => onSave(typed)}>{t('Save')}</Button>}
      </div>
    </section>
  );
}

type FishDetailsProps = {
  fish: CreatedFish;
  aquariums: ApiAquarium[];
  currentAquariumId: string;
  onBack: () => void;
  onUpdate: FishPanelProps['onUpdate'];
  onMove: FishPanelProps['onMove'];
  onMoveToAlbum: FishPanelProps['onMoveToAlbum'];
};

function FishDetails({
  fish,
  aquariums,
  currentAquariumId,
  onBack,
  onUpdate,
  onMove,
  onMoveToAlbum,
}: FishDetailsProps) {
  const [destinationId, setDestinationId] = useState('');
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const destinations = aquariums.filter((aquarium) => aquarium.id !== currentAquariumId);

  useEffect(() => {
    setDestinationId('');
    setError(null);
  }, [fish.id, currentAquariumId]);

  const createdDate = new Date(fish.createdAt);

  const formattedDate = Number.isNaN(createdDate.getTime())
    ? ''
    : formatDate(createdDate, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

  async function save(changes: Parameters<typeof onUpdate>[1]) {
    setBusy(true);
    setError(null);

    try {
      await onUpdate(fish.id, changes);
    } catch (error) {
      setError(errorText(error, t("The change wasn't saved. Try again.")));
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
      setError(errorText(error, t('Failed to move fish.')));
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveToAlbum() {
    setBusy(true);
    setError(null);

    try {
      await onMoveToAlbum(fish.id);
    } catch (error) {
      setError(errorText(error, t('The fish could not be moved. Try again.')));
      setBusy(false);
    }
  }

  return (
    <div className="fish-panel__profile">
      <FishPreview fish={fish} large />
      <p className="fish-panel__made">
        {getFishType(fish)}
        {formattedDate && t(', made {date}', { date: formattedDate })}
      </p>
      <FishLife fish={fish} />

      <NameField
        key={`name-${fish.name}`}
        label={t('Name')}
        value={fish.name}
        required
        busy={busy}
        onSave={(name) => void save({ name })}
      />
      <NameField
        key={`artist-${fish.artist ?? ''}`}
        label={t('Artist')}
        value={fish.artist ?? ''}
        busy={busy}
        onSave={(artist) => void save({ artist: artist || null })}
      />

      {destinations.length > 0 && (
        <section className="fish-panel__section">
          <span className="ui-label">{t('Move to another aquarium')}</span>
          <Select
            ariaLabel={t('Destination aquarium')}
            value={destinationId}
            options={[
              {
                value: '',
                label: t('Choose an aquarium'),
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
              {busy ? t('Moving…') : t('Move fish')}
            </Button>
          )}
        </section>
      )}

      <section className="fish-panel__section">
        <Button variant="secondary" disabled={busy} onClick={() => setSharing(true)}>
          <Icon name="share" size={18} />
          {t('Share')}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => void handleMoveToAlbum()}>
          <Icon name="album" size={18} />
          {t('Move to album')}
        </Button>
      </section>

      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}

      {sharing && (
        <Suspense fallback={null}>
          <ShareFishDialog fishId={fish.id} name={fish.name} onClose={() => setSharing(false)} />
        </Suspense>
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
  onUpdate,
  onMoveToAlbum,
  onMove,
  aquariums,
  currentAquariumId,
}: FishPanelProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  // The fish that just left, so nobody thinks it is lost.
  const [movedToAlbum, setMovedToAlbum] = useState<string | null>(null);

  useEffect(() => {
    if (!open || selectedFishId) setMovedToAlbum(null);
  }, [open, selectedFishId]);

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
        aria-label={t('Close fish panel')}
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
                aria-label={t('Back to fish list')}
                onClick={() => onSelectFish(null)}
              >
                <Icon name="back" />
              </button>
            )}

            <h2 id={titleId}>{selectedFish ? selectedFish.name : t('My fish')}</h2>
          </div>

          <button
            ref={closeRef}
            type="button"
            className="ui-icon-button"
            aria-label={t('Close fish panel')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="fish-panel__body">
          {movedToAlbum && !selectedFish && (
            <p className="fish-panel__moved" role="status">
              {rich(
                '{name} is in <album>the album</album> now.',
                { album: (words) => <Link to="/album">{words}</Link> },
                { name: movedToAlbum },
              )}
            </p>
          )}
          {selectedFish ? (
            <FishDetails
              key={selectedFish.id}
              fish={selectedFish}
              aquariums={aquariums}
              currentAquariumId={currentAquariumId}
              onBack={() => onSelectFish(null)}
              onUpdate={onUpdate}
              onMove={onMove}
              onMoveToAlbum={async (id) => {
                await onMoveToAlbum(id);
                setMovedToAlbum(selectedFish.name);
              }}
            />
          ) : fish.length === 0 ? (
            <div className="fish-panel__empty">
              <h3>{t('No fish yet')}</h3>
              <p>{t('Make a fish and it will swim here.')}</p>
              <Button onClick={onAddFish}>{t('Make a fish')}</Button>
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
              {t('Add fish')}
            </Button>
          </footer>
        )}
      </aside>
    </div>,
    document.body,
  );
}
