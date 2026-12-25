import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { missingPacks, type Pack } from '@aquarium/aquarium-engine/packs';
import { isHeldBack, lockedPack, type PackAccess } from '../../lib/packs-api';
import './AquariumAppearanceEditor.css';
import {
  applyAquariumTheme,
  isAquariumThemeSelected,
} from '../../features/aquarium-customization/themeRegistry';
import type { AquariumTheme } from '../../features/aquarium-customization/themeRegistry';
import type {
  AquariumDecorationAssetId,
  AquariumDecorationInstance,
} from '../../features/aquarium-customization/types';

import {
  DECORATION_CATALOG,
  DECORATION_CATEGORIES,
  DECORATION_REGISTRY,
  decorationPicture,
  type DecorationAssetDefinition,
} from '../../features/aquarium-customization/decorationRegistry';

import {
  findFreePlace,
  fitPlace,
  shiftPlace,
} from '../../features/aquarium-customization/decorationPlace';
import type {
  AquariumCustomization,
  AquariumBackground,
  AquariumSubstrate,
  AquariumLighting,
  AquariumBubbles,
} from '../../features/aquarium-customization/types';

type Props = {
  open: boolean;
  initialTab?: 'worlds' | 'decorate' | 'effects';
  value: AquariumCustomization;
  onChange: (next: AquariumCustomization) => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  saveError: string | null;
  themes: readonly AquariumTheme[];
  /** On a phone: half the screen, with Save at the top. */
  compact?: boolean;
  selectedDecorationId?: string | null;
  onDecorationSelect?: (id: string | null) => void;
  /** What is locked for this person, and the look that is saved. Without it everything is free. */
  packs?: Pick<PackAccess, 'packs' | 'hidden' | 'owned'> & {
    saved: AquariumCustomization;
    onSeePack: (pack: Pack) => void;
  };
};

const backgrounds: { id: AquariumBackground; label: string; gradient: string }[] = [
  { id: 'ocean', label: 'Ocean', gradient: 'linear-gradient(#075b91, #04132f)' },
  { id: 'coral', label: 'Coral', gradient: 'linear-gradient(#26b9c5, #07586e)' },
  { id: 'deep-sea', label: 'Deep Sea', gradient: 'linear-gradient(#182b61, #020818)' },
  { id: 'fantasy', label: 'Fantasy', gradient: 'linear-gradient(#6951bd, #15113d)' },
  {
    id: 'freshwater',
    label: 'Freshwater',
    gradient: 'linear-gradient(#6fae7c, #123c30)',
  },
  { id: 'kelp-forest', label: 'Kelp Forest', gradient: 'linear-gradient(#3aa08c, #06343a)' },
  { id: 'cave', label: 'Cave', gradient: 'radial-gradient(#5cc9d6, #1d6f86 45%, #1b2126 75%)' },
  { id: 'icy', label: 'Icy', gradient: 'linear-gradient(#7cc3d8, #12506c)' },
];

const substrates: {
  id: AquariumSubstrate;
  label: string;

  gradient: string;
}[] = [
  {
    id: 'sand',
    label: 'Sand',
    gradient: 'linear-gradient(160deg, #e4cf9c, #aa8650)',
  },
  {
    id: 'white-sand',
    label: 'White Sand',
    gradient: 'linear-gradient(160deg, #fff9e9, #c8c5b8)',
  },
  {
    id: 'pebbles',
    label: 'Pebbles',
    gradient: 'linear-gradient(160deg, #a9a293, #555c58)',
  },
  {
    id: 'dark-gravel',
    label: 'Dark Gravel',
    gradient: 'linear-gradient(160deg, #50545b, #171b23)',
  },
];

const lighting: { id: AquariumLighting; label: string }[] = [
  { id: 'sunny', label: 'Sunny' },
  { id: 'soft', label: 'Soft' },
  { id: 'night', label: 'Night' },
];

const bubbles: { id: AquariumBubbles; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'some', label: 'Some' },
  { id: 'lots', label: 'Lots' },
];

type CatalogCategory = 'all' | DecorationAssetDefinition['category'];
type EditorTab = 'worlds' | 'decorate' | 'effects';

const decorationColors = [
  { name: 'Ocean blue', hex: '#739fc8' },
  { name: 'Leaf green', hex: '#43ca78' },
  { name: 'Candy pink', hex: '#ff83a9' },
  { name: 'Sunshine yellow', hex: '#ffcf64' },
  { name: 'Magic purple', hex: '#aa8be8' },
  { name: 'Sunset orange', hex: '#ff9466' },
  { name: 'Coral red', hex: '#c8452b' },
  { name: 'Shell white', hex: '#e9dcc3' },
  { name: 'Stone gray', hex: '#8f887c' },
] as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const TABS: { id: EditorTab; label: string }[] = [
  { id: 'worlds', label: 'Themes' },
  { id: 'decorate', label: 'Decorations' },
  { id: 'effects', label: 'Water and light' },
];

const MAX_DECORATIONS = 30;

type ChoiceProps<Id extends string, Option> = {
  title: string;
  options: readonly (Option & { id: Id; label: string })[];
  selected: Id;
  onSelect: (id: Id) => void;
};

function Swatches<Id extends string>({
  title,
  options,
  selected,
  onSelect,
}: ChoiceProps<Id, { gradient: string }>) {
  return (
    <section>
      <h3>{title}</h3>
      <div className="look-grid look-grid--swatches">
        {options.map((option) => (
          <button
            type="button"
            key={option.id}
            className="look-choice"
            aria-pressed={selected === option.id}
            onClick={() => onSelect(option.id)}
          >
            <span className="look-choice__art" style={{ background: option.gradient }} />
            {option.label}
          </button>
        ))}
      </div>
    </section>
  );
}

function Segments<Id extends string>({
  title,
  options,
  selected,
  onSelect,
}: ChoiceProps<Id, unknown>) {
  return (
    <section>
      <h3>{title}</h3>
      <div className="ui-segments">
        {options.map((option) => (
          <button
            type="button"
            key={option.id}
            aria-pressed={selected === option.id}
            onClick={() => onSelect(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </section>
  );
}

export function AquariumAppearanceEditor({
  open,
  initialTab = 'worlds',
  value,
  onChange,
  onClose,
  onSave,
  saving,
  saveError,
  themes,
  compact = false,
  selectedDecorationId = null,
  onDecorationSelect,
  packs,
}: Props) {
  const [catalogCategory, setCatalogCategory] = useState<CatalogCategory>('all');
  const [activeTab, setActiveTab] = useState<EditorTab>(initialTab);
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(selectedDecorationId);
  const controlsRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const decorationInstances = value.decorationInstances ?? [];
  // What the aquarium looked like when the panel opened, to notice unsaved changes.
  const [openedWith, setOpenedWith] = useState<string | null>(null);
  const [askingToLeave, setAskingToLeave] = useState(false);

  useEffect(() => {
    setAskingToLeave(false);
    setOpenedWith(open ? JSON.stringify(value) : null);
    // Only opening or closing the panel sets a new starting point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const requestClose = () => {
    if (openedWith !== null && JSON.stringify(value) !== openedWith) setAskingToLeave(true);
    else onClose();
  };

  // The panel responds immediately to taps, even if its parent does not
  // update selectedDecorationId. External tank selections still sync here.
  useEffect(() => {
    setLocalSelectedId(selectedDecorationId);
  }, [selectedDecorationId]);

  const activeSelectedId = localSelectedId;
  const selectedDecoration = decorationInstances.find(
    (decoration) => decoration.id === activeSelectedId,
  );

  const selectDecoration = (id: string | null) => {
    setLocalSelectedId(id);
    if (id) {
      setActiveTab('decorate');
    }
    onDecorationSelect?.(id);
  };

  // Selecting a decoration in the list (or directly in the tank) should
  // reveal its controls immediately, even when the panel is scrolled above them.
  useEffect(() => {
    if (!open || !selectedDecoration) return;
    setActiveTab('decorate');
    const frame = requestAnimationFrame(() => {
      const controls = controlsRef.current;
      const scroller = scrollRef.current;
      if (!controls || !scroller) return;

      // Scroll only the editor, not the entire aquarium page.
      const controlsTop = controls.getBoundingClientRect().top;
      const scrollTop = scroller.getBoundingClientRect().top;
      scroller.scrollTo({
        top: scroller.scrollTop + controlsTop - scrollTop - 12,
        behavior: 'smooth',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, activeSelectedId]);

  const addDecoration = (assetId: AquariumDecorationAssetId) => {
    if (decorationInstances.length >= MAX_DECORATIONS) return;

    const asset = DECORATION_REGISTRY[assetId];

    const instance: AquariumDecorationInstance = {
      id: crypto.randomUUID(),
      assetId,
      ...findFreePlace({ assetId, scale: asset.defaultScale }, decorationInstances),
      scale: asset.defaultScale,
      rotation: 0,
      color: asset.defaultColor,
    };

    onChange({
      ...value,
      decorationInstances: [...decorationInstances, instance],
    });

    selectDecoration(instance.id);
  };

  const updateDecoration = (id: string, changes: Partial<AquariumDecorationInstance>) => {
    onChange({
      ...value,
      decorationInstances: decorationInstances.map((decoration) =>
        decoration.id === id ? { ...decoration, ...changes } : decoration,
      ),
    });
  };

  const removeDecoration = (id: string) => {
    onChange({
      ...value,
      decorationInstances: decorationInstances.filter((decoration) => decoration.id !== id),
    });

    selectDecoration(null);
  };

  if (!open) return null;

  const full = decorationInstances.length >= MAX_DECORATIONS;

  // The saved theme stays free to go back to, whatever pack it is in now.
  const isSaved = (theme: AquariumTheme) => theme.id === packs?.saved.themeId;
  const isPackTheme = (theme: AquariumTheme) =>
    lockedPack(packs, 'themes', theme.id) !== undefined && !isSaved(theme);
  const isPackDecoration = (item: DecorationAssetDefinition) =>
    lockedPack(packs, 'decorations', item.id) !== undefined;
  const shownThemes = themes.filter(
    (theme) => isSaved(theme) || !isHeldBack(packs, 'themes', theme.id),
  );
  const freeThemes = shownThemes.filter((theme) => !isPackTheme(theme));
  const packThemes = shownThemes.filter(isPackTheme);
  const shownDecorations = DECORATION_CATALOG.filter(
    (item) =>
      (catalogCategory === 'all' || item.category === catalogCategory) &&
      !isHeldBack(packs, 'decorations', item.id),
  );
  const packDecorations = shownDecorations.filter(isPackDecoration);
  // Something in the aquarium is only being tried, so there is nothing to save yet.
  const tried = packs && missingPacks(packs.packs, value, packs.saved, packs.owned)[0];

  const themeChoice = (theme: AquariumTheme, pack?: Pack) => (
    <button
      key={theme.id}
      type="button"
      className="look-choice"
      aria-pressed={isAquariumThemeSelected(value, theme)}
      onClick={() => onChange(applyAquariumTheme(value, theme))}
    >
      <span className="look-choice__art" style={{ background: theme.gradient }}>
        {theme.preview && <img src={theme.preview} alt="" loading="lazy" />}
      </span>
      {theme.name}
      {pack && <small>{pack.name}</small>}
    </button>
  );

  const decorationChoice = (item: DecorationAssetDefinition) => (
    <button
      key={item.id}
      type="button"
      className="look-choice"
      disabled={full}
      onClick={() => addDecoration(item.id)}
      aria-label={`Add ${item.name}`}
    >
      <span className="look-choice__art">
        <img src={decorationPicture(item.id)} alt="" width={160} height={160} loading="lazy" />
      </span>
      {item.name}
    </button>
  );

  const packTitle = (
    <h3>
      From packs
      <small>Tap to try</small>
    </h3>
  );

  const saveButton = tried ? (
    <Button onClick={() => packs.onSeePack(tried)}>See pack</Button>
  ) : (
    <Button onClick={onSave} disabled={saving}>
      {saving ? 'Saving…' : 'Save'}
    </Button>
  );

  return (
    <aside
      className={`look-editor${compact ? ' look-editor--compact' : ''}`}
      aria-label="Decorate your aquarium"
    >
      <header className="look-editor__header">
        <h2>Decorate</h2>
        {compact && !askingToLeave && saveButton}
        <button
          type="button"
          className="ui-icon-button"
          onClick={requestClose}
          disabled={saving}
          aria-label="Close editor"
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="look-tabs" aria-label="What to change" role="tablist">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => {
              setActiveTab(id);
              scrollRef.current?.scrollTo({ top: 0 });
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="look-editor__scroll" ref={scrollRef}>
        {activeTab === 'worlds' && (
          <section aria-label="Themes">
            <p className="look-editor__hint">Your own decorations stay when you switch themes.</p>
            <div className="look-grid look-grid--themes">
              {freeThemes.map((theme) => themeChoice(theme))}
              <button
                type="button"
                className="look-choice"
                aria-pressed={value.themeId === null}
                onClick={() => onChange({ ...value, themeId: null })}
              >
                <span
                  className="look-choice__art"
                  style={{
                    background: 'linear-gradient(#0b6ba3, #0a3557 72%, #cdb98a 73%, #a88f5f)',
                  }}
                />
                Empty
              </button>
            </div>
            {packThemes.length > 0 && (
              <div className="look-packs">
                {packTitle}
                <div className="look-grid look-grid--themes">
                  {packThemes.map((theme) =>
                    themeChoice(theme, lockedPack(packs, 'themes', theme.id)),
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'decorate' && (
          <>
            {decorationInstances.length > 0 && (
              <section>
                <h3>
                  In your aquarium
                  <small>
                    {decorationInstances.length} of {MAX_DECORATIONS}
                  </small>
                </h3>
                <div className="look-owned">
                  {decorationInstances.map((decoration, index) => (
                    <button
                      key={decoration.id}
                      type="button"
                      aria-pressed={activeSelectedId === decoration.id}
                      aria-label={`Change ${DECORATION_REGISTRY[decoration.assetId].name} ${index + 1}`}
                      title={DECORATION_REGISTRY[decoration.assetId].name}
                      onClick={() => selectDecoration(decoration.id)}
                    >
                      <img src={decorationPicture(decoration.assetId)} alt="" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {selectedDecoration && (
              <div className="look-controls" ref={controlsRef}>
                <h3>{DECORATION_REGISTRY[selectedDecoration.assetId].name}</h3>

                <div className="look-controls__row" role="group" aria-label="Move decoration">
                  <span>Move</span>
                  {(
                    [
                      ['Move left', 'back', { x: -0.05 }],
                      ['Move right', 'forward', { x: 0.05 }],
                      ['Move farther away', 'farther', { depth: -0.1 }],
                      ['Move closer', 'closer', { depth: 0.1 }],
                    ] as const
                  ).map(([label, icon, by]) => {
                    const from = fitPlace(selectedDecoration);
                    const to = shiftPlace(selectedDecoration, by);
                    const isStuck = Math.hypot(to.x - from.x, to.depth - from.depth) < 0.002;
                    return (
                      <button
                        key={label}
                        type="button"
                        className="ui-icon-button"
                        aria-label={label}
                        title={label}
                        disabled={isStuck}
                        onClick={() => updateDecoration(selectedDecoration.id, to)}
                      >
                        <Icon name={icon} />
                      </button>
                    );
                  })}
                </div>

                <div className="look-controls__row" role="group" aria-label="Rotate decoration">
                  <span>Turn</span>
                  <button
                    type="button"
                    className="ui-icon-button"
                    aria-label="Rotate left"
                    onClick={() =>
                      updateDecoration(selectedDecoration.id, {
                        rotation: clamp(
                          Number((selectedDecoration.rotation - Math.PI / 12).toFixed(3)),
                          -Math.PI,
                          Math.PI,
                        ),
                      })
                    }
                  >
                    <Icon name="turnLeft" />
                  </button>
                  <button
                    type="button"
                    className="ui-icon-button"
                    aria-label="Rotate right"
                    onClick={() =>
                      updateDecoration(selectedDecoration.id, {
                        rotation: clamp(
                          Number((selectedDecoration.rotation + Math.PI / 12).toFixed(3)),
                          -Math.PI,
                          Math.PI,
                        ),
                      })
                    }
                  >
                    <Icon name="turnRight" />
                  </button>
                </div>

                <div className="look-controls__row">
                  <label htmlFor={`decoration-size-${selectedDecoration.id}`}>Size</label>
                  <input
                    id={`decoration-size-${selectedDecoration.id}`}
                    type="range"
                    min={DECORATION_REGISTRY[selectedDecoration.assetId].minScale}
                    max={DECORATION_REGISTRY[selectedDecoration.assetId].maxScale}
                    step="0.05"
                    value={selectedDecoration.scale}
                    onChange={(event) =>
                      updateDecoration(selectedDecoration.id, {
                        scale: Number(event.target.value),
                      })
                    }
                  />
                </div>

                <div className="look-colors" role="group" aria-label="Decoration colors">
                  {decorationColors.map(({ name, hex }) => (
                    <button
                      key={hex}
                      type="button"
                      style={{ backgroundColor: hex }}
                      aria-label={name}
                      title={name}
                      aria-pressed={selectedDecoration.color?.toLowerCase() === hex}
                      onClick={() => updateDecoration(selectedDecoration.id, { color: hex })}
                    />
                  ))}
                </div>

                <Button variant="danger" onClick={() => removeDecoration(selectedDecoration.id)}>
                  <Icon name="trash" size={18} />
                  Remove
                </Button>
              </div>
            )}

            <section>
              <h3>Add a decoration</h3>
              {full && (
                <p className="look-editor__hint" role="status">
                  Your aquarium is full. Remove a decoration to add another.
                </p>
              )}
              <div className="look-filter" role="group" aria-label="Decoration categories">
                {([{ id: 'all', label: 'All' }, ...DECORATION_CATEGORIES] as const).map(
                  ({ id: category, label }) => (
                    <button
                      key={category}
                      type="button"
                      aria-pressed={catalogCategory === category}
                      onClick={() => setCatalogCategory(category)}
                    >
                      {label}
                    </button>
                  ),
                )}
              </div>
              <div className="look-grid look-grid--catalog">
                {shownDecorations.filter((item) => !isPackDecoration(item)).map(decorationChoice)}
              </div>
              {packDecorations.length > 0 && (
                <div className="look-packs">
                  {packTitle}
                  <div className="look-grid look-grid--catalog">
                    {packDecorations.map(decorationChoice)}
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'effects' && (
          <>
            <Swatches
              title="Water"
              options={backgrounds}
              selected={value.background}
              onSelect={(background) => onChange({ ...value, background })}
            />
            <Swatches
              title="Floor"
              options={substrates}
              selected={value.substrate}
              onSelect={(substrate) => onChange({ ...value, substrate })}
            />
            <Segments
              title="Light"
              options={lighting}
              selected={value.lighting}
              onSelect={(next) => onChange({ ...value, lighting: next })}
            />
            <Segments
              title="Bubbles"
              options={bubbles}
              selected={value.bubbles}
              onSelect={(next) => onChange({ ...value, bubbles: next })}
            />
          </>
        )}
      </div>

      {(!compact || saveError || askingToLeave) && (
        <footer className="look-editor__footer">
          {saveError && (
            <p className="ui-error" role="alert">
              {saveError}
            </p>
          )}
          {askingToLeave ? (
            <div role="alertdialog" aria-label="Unsaved changes" className="look-editor__leave">
              <strong>{tried ? `This look needs ${tried.name}` : 'Save your changes?'}</strong>
              {saveButton}
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                Don't save
              </Button>
              <Button variant="ghost" onClick={() => setAskingToLeave(false)} disabled={saving}>
                Keep decorating
              </Button>
            </div>
          ) : (
            !compact && saveButton
          )}
        </footer>
      )}
    </aside>
  );
}
