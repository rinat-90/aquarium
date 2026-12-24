import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  ALWAYS_FREE,
  PACK_PRICE,
  packOf,
  type Pack,
  type PackThings,
} from '@aquarium/aquarium-engine/packs';
import { ModelSprite } from '@aquarium/web/src/components/AquariumWindow/FishSprite';
import { PackWindow } from '@aquarium/web/src/components/PackWindow/PackWindow';
import { PackEditorSkeleton } from '../Skeletons';
import { Button } from '@aquarium/web/src/components/ui/Button';
import { ConfirmModal } from '@aquarium/web/src/components/ui/ConfirmModal';
import { SwitchRow } from '@aquarium/web/src/components/ui/SwitchRow';
import { FISH_SPECIES_LIST } from '@aquarium/web/src/config/fishSpecies';
import {
  DECORATION_CATALOG,
  decorationPicture,
} from '@aquarium/web/src/features/aquarium-customization/decorationRegistry';
import { AQUARIUM_THEMES } from '@aquarium/web/src/features/aquarium-customization/themeRegistry';
import { useUnsavedChanges } from '@aquarium/web/src/hooks/useUnsavedChanges';
import { adminPacksApi, type AdminPack, type PackDraft } from '../lib/admin-packs-api';
import { NotFound } from '../NotFound';
import { useAdminPacks } from './useAdminPacks';
import '@aquarium/web/src/components/AquariumAppearanceEditor/AquariumAppearanceEditor.css';
import './AdminPacks.css';

type Kind = keyof PackThings;

const isFree = (kind: 'themes' | 'species', id: string) =>
  (ALWAYS_FREE[kind] as readonly string[]).includes(id);
const THEMES = AQUARIUM_THEMES.filter(({ id }) => !isFree('themes', id));
const ANIMALS = FISH_SPECIES_LIST.filter(
  ({ id, previewOnly }) => !previewOnly && !isFree('species', id),
);

const EMPTY: PackDraft = {
  name: '',
  price: 499,
  themes: [],
  species: [],
  decorations: [],
  published: false,
};

/** One pack: its name, price and contents, and whether it is in the shop. */
export function PackEditorPage() {
  const { id = 'new' } = useParams<{ id: string }>();
  const { packs, failed, load } = useAdminPacks();

  if (failed) {
    return (
      <div role="alert">
        <p>The pack didn&apos;t load. Check your connection and try again.</p>
        <Button onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!packs) return <PackEditorSkeleton />;
  const saved = packs.find((pack) => pack.id === id);
  if (!saved && id !== 'new') return <NotFound />;
  return <PackEditor key={id} saved={saved} others={packs.filter((pack) => pack.id !== id)} />;
}

function PackEditor({ saved, others }: { saved?: AdminPack; others: AdminPack[] }) {
  const navigate = useNavigate();
  const [start] = useState<PackDraft>(() => {
    if (!saved) return EMPTY;
    const { id: _, owners: __, ...draft } = saved;
    return draft;
  });
  const [draft, setDraft] = useState(start);
  const [price, setPrice] = useState((start.price / 100).toFixed(2));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Once it is saved or deleted, leaving this page loses nothing.
  const [done, setDone] = useState(false);

  const cents = /^\d+([.,]\d{1,2})?$/.test(price.trim())
    ? Math.round(Number(price.trim().replace(',', '.')) * 100)
    : NaN;
  const next = { ...draft, name: draft.name.trim(), price: cents };
  const unsaved = JSON.stringify(next) !== JSON.stringify(start);
  const isEmpty = [draft.themes, draft.species, draft.decorations].every((list) => !list.length);
  const owners = saved?.owners ?? 0;
  useUnsavedChanges(unsaved && !done);

  // After the line above has heard that nothing is unsaved.
  useEffect(() => {
    if (done) void navigate('/packs');
  }, [done, navigate]);

  async function save() {
    if (!next.name) return setError('Give the pack a name.');
    if (!(cents >= PACK_PRICE.min && cents <= PACK_PRICE.max)) {
      return setError('The price can be from $0.99 to $99.99.');
    }
    if (next.published && isEmpty) return setError('Choose something for the pack first.');
    setSaving(true);
    setError('');
    try {
      if (saved) await adminPacksApi.change(saved.id, next);
      else await adminPacksApi.create(next);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the pack.');
      setSaving(false);
    }
  }

  /** What every choice of a theme, an animal or a decoration needs. */
  function choice(kind: Kind, id: string) {
    const list = draft[kind] as readonly string[];
    const chosen = list.includes(id);
    const other = packOf(others, kind, id);
    const isKept = owners > 0 && (start[kind] as readonly string[]).includes(id);
    return {
      note: other?.name,
      props: {
        type: 'button' as const,
        className: 'look-choice',
        'aria-pressed': chosen,
        disabled: other !== undefined || isKept,
        onClick: () =>
          setDraft({
            ...draft,
            [kind]: chosen ? list.filter((item) => item !== id) : [...list, id],
          }),
      },
    };
  }

  return (
    <div className="pack-editor">
      <header className="page-head">
        <h1>{saved ? saved.name : 'New pack'}</h1>
      </header>

      <div className="pack-editor__facts">
        <div>
          <label className="ui-label" htmlFor="pack-name">
            Name
          </label>
          <input
            id="pack-name"
            className="ui-input"
            maxLength={40}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </div>
        <div>
          <label className="ui-label" htmlFor="pack-price">
            Price in US dollars
          </label>
          <input
            id="pack-price"
            className="ui-input"
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </div>
      </div>
      <SwitchRow
        icon="shop"
        label="In the shop"
        on={draft.published}
        onChange={(published) => setDraft({ ...draft, published })}
      />
      {owners > 0 && (
        <p className="pack-editor__note">
          Somebody has this pack, so you can add things but not take them out.
        </p>
      )}

      <section>
        <h2>Themes</h2>
        <p className="pack-editor__note">
          The first one you choose is the picture of the pack. Sunny Reef and Sunken Ship are always
          free.
        </p>
        <div className="look-grid pack-editor__themes">
          {THEMES.map((theme) => {
            const { note, props } = choice('themes', theme.id);
            return (
              <button key={theme.id} {...props}>
                <span className="look-choice__art" style={{ background: theme.gradient }}>
                  {theme.preview && <img src={theme.preview} alt="" loading="lazy" />}
                </span>
                {theme.name}
                {note && <small>In {note}</small>}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2>Animals</h2>
        <p className="pack-editor__note">Classic, Clownfish and Blue tang are always free.</p>
        <div className="look-grid look-grid--catalog">
          {ANIMALS.map((animal) => {
            const { note, props } = choice('species', animal.id);
            return (
              <button key={animal.id} {...props}>
                <span className="look-choice__art pack-editor__animal">
                  <ModelSprite
                    species={animal.id}
                    bodyColor={animal.bodyColor}
                    finColor={animal.finColor}
                  />
                </span>
                {animal.name}
                {note && <small>In {note}</small>}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2>Decorations</h2>
        <div className="look-grid look-grid--catalog">
          {DECORATION_CATALOG.map((item) => {
            const { note, props } = choice('decorations', item.id);
            return (
              <button key={item.id} {...props}>
                <span className="look-choice__art">
                  <img
                    src={decorationPicture(item.id)}
                    alt=""
                    width={160}
                    height={160}
                    loading="lazy"
                  />
                </span>
                {item.name}
                {note && <small>In {note}</small>}
              </button>
            );
          })}
        </div>
      </section>

      <footer className="pack-editor__footer">
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
        {saved && owners === 0 && (
          <Button variant="danger" disabled={saving} onClick={() => setDeleting(true)}>
            Delete
          </Button>
        )}
        <Button variant="secondary" disabled={isEmpty} onClick={() => setPreviewing(true)}>
          Preview
        </Button>
        <Button disabled={saving || !unsaved} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </footer>

      {previewing && (
        <PackWindow
          lookOnly
          pack={{ ...next, id: 'preview', name: next.name || 'New pack' } satisfies Pack}
          returnTo="/packs"
          onGot={async () => {}}
          onClose={() => setPreviewing(false)}
        />
      )}
      {deleting && saved && (
        <ConfirmModal
          title={`Delete ${saved.name}?`}
          message="Everything in it becomes free, or can go into another pack."
          confirmLabel="Delete"
          onConfirm={async () => {
            await adminPacksApi.remove(saved.id);
            setDone(true);
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </div>
  );
}
