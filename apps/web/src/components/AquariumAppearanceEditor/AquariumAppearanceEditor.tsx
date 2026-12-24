import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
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

import type {
  AquariumCustomization,
  AquariumBackground,
  AquariumSubstrate,
  AquariumLighting,
  AquariumBubbles,
} from '../../features/aquarium-customization/types';
import { msg, t } from '../../i18n';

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
};

const backgrounds: { id: AquariumBackground; label: string; gradient: string }[] = [
  { id: 'ocean', label: msg('Ocean'), gradient: 'linear-gradient(#075b91, #04132f)' },
  { id: 'coral', label: msg('Coral'), gradient: 'linear-gradient(#26b9c5, #07586e)' },
  { id: 'deep-sea', label: msg('Deep Sea'), gradient: 'linear-gradient(#182b61, #020818)' },
  { id: 'fantasy', label: msg('Fantasy'), gradient: 'linear-gradient(#6951bd, #15113d)' },
  {
    id: 'freshwater',
    label: msg('Freshwater'),
    gradient: 'linear-gradient(#6fae7c, #123c30)',
  },
  { id: 'kelp-forest', label: msg('Kelp Forest'), gradient: 'linear-gradient(#3aa08c, #06343a)' },
  { id: 'icy', label: msg('Icy'), gradient: 'linear-gradient(#7cc3d8, #12506c)' },
];

const substrates: {
  id: AquariumSubstrate;
  label: string;

  gradient: string;
}[] = [
  {
    id: 'sand',
    label: msg('Sand'),
    gradient: 'linear-gradient(160deg, #e4cf9c, #aa8650)',
  },
  {
    id: 'white-sand',
    label: msg('White Sand'),
    gradient: 'linear-gradient(160deg, #fff9e9, #c8c5b8)',
  },
  {
    id: 'pebbles',
    label: msg('Pebbles'),
    gradient: 'linear-gradient(160deg, #a9a293, #555c58)',
  },
  {
    id: 'dark-gravel',
    label: msg('Dark Gravel'),
    gradient: 'linear-gradient(160deg, #50545b, #171b23)',
  },
];

const lighting: { id: AquariumLighting; label: string }[] = [
  { id: 'sunny', label: msg('Sunny') },
  { id: 'soft', label: msg('Soft') },
  { id: 'night', label: msg('Night') },
];

const bubbles: { id: AquariumBubbles; label: string }[] = [
  { id: 'none', label: msg('None') },
  { id: 'some', label: msg('Some') },
  { id: 'lots', label: msg('Lots') },
];

type CatalogCategory = 'all' | DecorationAssetDefinition['category'];
type EditorTab = 'worlds' | 'decorate' | 'effects';

const decorationColors = [
  { name: msg('Ocean blue'), hex: '#739fc8' },
  { name: msg('Leaf green'), hex: '#43ca78' },
  { name: msg('Candy pink'), hex: '#ff83a9' },
  { name: msg('Sunshine yellow'), hex: '#ffcf64' },
  { name: msg('Magic purple'), hex: '#aa8be8' },
  { name: msg('Sunset orange'), hex: '#ff9466' },
  { name: msg('Coral red'), hex: '#c8452b' },
  { name: msg('Shell white'), hex: '#e9dcc3' },
  { name: msg('Stone gray'), hex: '#8f887c' },
] as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const TABS: { id: EditorTab; label: string }[] = [
  { id: 'worlds', label: msg('Themes') },
  { id: 'decorate', label: msg('Decorations') },
  { id: 'effects', label: msg('Water and light') },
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
            {t(option.label)}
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
            {t(option.label)}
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
      x: 0.5,
      depth: 0.5,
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

  const saveButton = (
    <Button onClick={onSave} disabled={saving}>
      {saving ? t('Saving…') : t('Save')}
    </Button>
  );

  return (
    <aside
      className={`look-editor${compact ? ' look-editor--compact' : ''}`}
      aria-label={t('Decorate your aquarium')}
    >
      <header className="look-editor__header">
        <h2>{t('Decorate')}</h2>
        {compact && !askingToLeave && saveButton}
        <button
          type="button"
          className="ui-icon-button"
          onClick={requestClose}
          disabled={saving}
          aria-label={t('Close editor')}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="look-tabs" aria-label={t('What to change')} role="tablist">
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
            {' '}
            {t(label)}{' '}
          </button>
        ))}
      </div>

      <div className="look-editor__scroll" ref={scrollRef}>
        {activeTab === 'worlds' && (
          <section aria-label={t('Themes')}>
            <p className="look-editor__hint">
              {t('Your own decorations stay when you switch themes.')}
            </p>
            <div className="look-grid look-grid--themes">
              {themes.map((theme) => {
                const selected = isAquariumThemeSelected(value, theme);
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className="look-choice"
                    aria-pressed={selected}
                    onClick={() => onChange(applyAquariumTheme(value, theme))}
                  >
                    <span className="look-choice__art" style={{ background: theme.gradient }}>
                      {theme.preview && <img src={theme.preview} alt="" loading="lazy" />}
                    </span>
                    {t(theme.name)}
                  </button>
                );
              })}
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
                {t('Empty')}
              </button>
            </div>
          </section>
        )}

        {activeTab === 'decorate' && (
          <>
            {decorationInstances.length > 0 && (
              <section>
                <h3>
                  {t('In your aquarium')}
                  <small>
                    {t('{count} of {most}', {
                      count: decorationInstances.length,
                      most: MAX_DECORATIONS,
                    })}
                  </small>
                </h3>
                <div className="look-owned">
                  {decorationInstances.map((decoration, index) => (
                    <button
                      key={decoration.id}
                      type="button"
                      aria-pressed={activeSelectedId === decoration.id}
                      aria-label={t('Change {name} {number}', {
                        name: t(DECORATION_REGISTRY[decoration.assetId].name),
                        number: index + 1,
                      })}
                      title={t(DECORATION_REGISTRY[decoration.assetId].name)}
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
                <h3>{t(DECORATION_REGISTRY[selectedDecoration.assetId].name)}</h3>

                <div className="look-controls__row" role="group" aria-label={t('Move decoration')}>
                  <span>{t('Move')}</span>
                  <button
                    type="button"
                    className="ui-icon-button"
                    aria-label={t('Move left')}
                    disabled={selectedDecoration.x <= 0.06}
                    onClick={() =>
                      updateDecoration(selectedDecoration.id, {
                        x: clamp(Number((selectedDecoration.x - 0.05).toFixed(2)), 0.06, 0.94),
                      })
                    }
                  >
                    <Icon name="back" />
                  </button>
                  <button
                    type="button"
                    className="ui-icon-button"
                    aria-label={t('Move right')}
                    disabled={selectedDecoration.x >= 0.94}
                    onClick={() =>
                      updateDecoration(selectedDecoration.id, {
                        x: clamp(Number((selectedDecoration.x + 0.05).toFixed(2)), 0.06, 0.94),
                      })
                    }
                  >
                    <Icon name="forward" />
                  </button>
                </div>

                <div
                  className="look-controls__row"
                  role="group"
                  aria-label={t('Rotate decoration')}
                >
                  <span>{t('Turn')}</span>
                  <button
                    type="button"
                    className="ui-icon-button"
                    aria-label={t('Rotate left')}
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
                    aria-label={t('Rotate right')}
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
                  <label htmlFor={`decoration-size-${selectedDecoration.id}`}>{t('Size')}</label>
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

                <div className="look-colors" role="group" aria-label={t('Decoration colors')}>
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
                  {t('Remove')}
                </Button>
              </div>
            )}

            <section>
              <h3>{t('Add a decoration')}</h3>
              {full && (
                <p className="look-editor__hint" role="status">
                  {t('Your aquarium is full. Remove a decoration to add another.')}
                </p>
              )}
              <div className="look-filter" role="group" aria-label={t('Decoration categories')}>
                {([{ id: 'all', label: t('All') }, ...DECORATION_CATEGORIES] as const).map(
                  ({ id: category, label }) => (
                    <button
                      key={category}
                      type="button"
                      aria-pressed={catalogCategory === category}
                      onClick={() => setCatalogCategory(category)}
                    >
                      {' '}
                      {t(label)}{' '}
                    </button>
                  ),
                )}
              </div>
              <div className="look-grid look-grid--catalog">
                {DECORATION_CATALOG.filter(
                  (item) => catalogCategory === 'all' || item.category === catalogCategory,
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="look-choice"
                    disabled={full}
                    onClick={() => addDecoration(item.id)}
                    aria-label={t('Add {name}', { name: t(item.name) })}
                  >
                    <span className="look-choice__art">
                      <img
                        src={decorationPicture(item.id)}
                        alt=""
                        width={160}
                        height={160}
                        loading="lazy"
                      />
                    </span>
                    {t(item.name)}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {activeTab === 'effects' && (
          <>
            <Swatches
              title={t('Water')}
              options={backgrounds}
              selected={value.background}
              onSelect={(background) => onChange({ ...value, background })}
            />
            <Swatches
              title={t('Floor')}
              options={substrates}
              selected={value.substrate}
              onSelect={(substrate) => onChange({ ...value, substrate })}
            />
            <Segments
              title={t('Light')}
              options={lighting}
              selected={value.lighting}
              onSelect={(next) => onChange({ ...value, lighting: next })}
            />
            <Segments
              title={t('Bubbles')}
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
            <div
              role="alertdialog"
              aria-label={t('Unsaved changes')}
              className="look-editor__leave"
            >
              <strong>{t('Save your changes?')}</strong>
              <Button onClick={onSave} disabled={saving} autoFocus>
                {saving ? t('Saving…') : t('Save')}
              </Button>
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                {t("Don't save")}
              </Button>
              <Button variant="ghost" onClick={() => setAskingToLeave(false)} disabled={saving}>
                {t('Keep decorating')}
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
