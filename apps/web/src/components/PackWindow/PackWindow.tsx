import { useEffect, useState, type FormEvent } from 'react';
import type { Pack } from '@aquarium/aquarium-engine/packs';
import { FISH_SPECIES, type FishSpeciesId } from '../../config/fishSpecies';
import {
  DECORATION_REGISTRY,
  decorationPicture,
} from '../../features/aquarium-customization/decorationRegistry';
import { AQUARIUM_THEMES } from '../../features/aquarium-customization/themeRegistry';
import { googleProblem } from '../../lib/google-sign-in';
import { formatPrice, packsApi, type PackAccess } from '../../lib/packs-api';
import { ModelSprite } from '../AquariumWindow/FishSprite';
import { GoogleButton } from '../GoogleButton/GoogleButton';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import './PackWindow.css';

type Props = {
  pack: Pack;
  /** Where Google brings the person back to. That page opens this window again. */
  returnTo: string;
  /** Came back from Google: go on where they left. */
  resume?: boolean;
  /** What Google answered, if it sent the person back with a problem. */
  googleError?: string | null;
  onGot: () => Promise<void>;
  onClose: () => void;
};

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const count = (many: number, word: string) =>
  `${NUMBERS[many] ?? many} ${word}${many === 1 ? '' : 's'}`;

const animalsOf = (pack: Pack) => pack.species.map((id) => FISH_SPECIES[id as FishSpeciesId]);

function PackContents({ pack }: { pack: Pack }) {
  const themes = AQUARIUM_THEMES.filter((theme) =>
    (pack.themes as readonly string[]).includes(theme.id),
  );
  const animals = animalsOf(pack);

  return (
    <div className="pack-window">
      <div className="pack-window__scene">
        <img src={`/scenes/${pack.themes[0]}.webp`} alt="" />
        {animals.map((animal, index) => (
          <ModelSprite
            key={animal.id}
            species={animal.id}
            bodyColor={animal.bodyColor}
            finColor={animal.finColor}
            style={{ width: '38%', left: `${52 - index * 44}%`, top: `${26 - index * 12}%` }}
          />
        ))}
      </div>

      <h3>{count(themes.length, 'theme')}</h3>
      <ul className="pack-window__themes">
        {themes.map((theme) => (
          <li key={theme.id}>
            <img src={theme.preview} alt="" />
            {theme.name}
          </li>
        ))}
      </ul>

      <h3>
        {animals.map((animal) => animal.name).join(', ')} and{' '}
        {count(pack.decorations.length, 'decoration').toLowerCase()}
      </h3>
      <ul className="pack-window__things">
        {animals.map((animal) => (
          <li key={animal.id} title={animal.name}>
            <ModelSprite
              species={animal.id}
              bodyColor={animal.bodyColor}
              finColor={animal.finColor}
            />
          </li>
        ))}
        {pack.decorations.map((id) => (
          <li key={id} title={DECORATION_REGISTRY[id].name}>
            <img src={decorationPicture(id)} alt={DECORATION_REGISTRY[id].name} />
          </li>
        ))}
      </ul>

      <p className="pack-window__note">
        Pay once and keep it, in all your aquariums and on every TV.
      </p>
    </div>
  );
}

/** What is in a pack, and then the step where a grown-up confirms. */
export function PackWindow({
  pack,
  returnTo,
  resume = false,
  googleError = null,
  onGot,
  onClose,
}: Props) {
  const [confirming, setConfirming] = useState(resume);
  const [proof, setProof] = useState<PackAccess['proof'] | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => googleProblem(googleError));

  // Asked anew each time, because a sign-in is good for a short while and one pack.
  useEffect(() => {
    if (!confirming) return;
    let cancelled = false;
    packsApi.access().then(
      (access) => !cancelled && setProof(access.proof),
      () => {
        if (cancelled) return;
        setError('Could not reach the server. Please try again.');
        setConfirming(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [confirming]);

  const close = () => {
    if (!busy) onClose();
  };

  async function getPack(event?: FormEvent) {
    event?.preventDefault();
    if (busy || (proof === 'password' && !password)) return;
    setBusy(true);
    setError('');
    try {
      await packsApi.get(pack.id, proof === 'password' ? password : undefined);
      await onGot();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  const problem = error && (
    <p className="ui-error" role="alert">
      {error}
    </p>
  );

  if (!confirming) {
    return (
      <Modal
        open
        title={pack.name}
        onClose={close}
        footer={
          <Button
            onClick={() => {
              setError('');
              setConfirming(true);
            }}
          >
            Get it for {formatPrice(pack.price)}
          </Button>
        }
      >
        <PackContents pack={pack} />
        {problem}
      </Modal>
    );
  }

  return (
    <Modal
      // A new window, so that the cursor goes to the password.
      key={proof}
      open
      size="small"
      title="For grown-ups"
      description={
        proof === 'password'
          ? `Enter your account password to get ${pack.name}.`
          : proof === 'sign-in'
            ? `Sign in with Google again to get ${pack.name}.`
            : undefined
      }
      onClose={close}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={close}>
            Cancel
          </Button>
          {proof === 'sign-in' ? (
            <GoogleButton returnTo={returnTo} errorPath={returnTo} onError={setError} />
          ) : (
            <Button
              disabled={busy || proof === null || (proof === 'password' && !password)}
              onClick={() => void getPack()}
            >
              {busy ? 'Please wait…' : 'Get the pack'}
            </Button>
          )}
        </>
      }
    >
      <div className="pack-window">
        <div className="pack-window__sum">
          <img src={`/themes/${pack.themes[0]}.webp`} alt="" />
          <span>
            <strong>{pack.name}</strong>
            One payment, no subscription
          </span>
          <strong>{formatPrice(pack.price)}</strong>
        </div>
        {proof === 'password' && (
          <form onSubmit={(event) => void getPack(event)}>
            <label className="ui-label" htmlFor="pack-password">
              Password
            </label>
            <input
              id="pack-password"
              className="ui-input"
              type="password"
              autoComplete="current-password"
              value={password}
              disabled={busy}
              onChange={(event) => setPassword(event.target.value)}
            />
          </form>
        )}
        {problem}
        {/* Until payments exist. Replace it together with the payment step. */}
        <p className="pack-window__note">
          This is a test: payments are not connected, so nothing is charged. We ask every time, so
          children can&apos;t buy by accident.
        </p>
      </div>
    </Modal>
  );
}
