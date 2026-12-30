import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Pack, PackThings } from '@aquarium/aquarium-engine/packs';
import { FISH_SPECIES, type FishSpeciesId } from '../../config/fishSpecies';
import {
  DECORATION_REGISTRY,
  decorationPicture,
} from '../../features/aquarium-customization/decorationRegistry';
import { AQUARIUM_THEMES } from '../../features/aquarium-customization/themeRegistry';
import { signInProblem } from '../../lib/other-sign-ins';
import type { PackReturn } from '../../lib/pack-trial';
import { inPhoneApp } from '../../lib/phone-app';
import { formatPrice, packPicture, packsApi, type PackAccess } from '../../lib/packs-api';
import { ModelSprite } from '../AquariumWindow/FishSprite';
import { SignInButtons } from '../SignInButtons/SignInButtons';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import './PackWindow.css';

type Props = {
  pack: Pack;
  /** Where Stripe and Google bring the person back to. That page opens this window again. */
  returnTo: string;
  /** Came back from Stripe or Google: go on where they left. */
  cameBack?: Pick<PackReturn, 'error' | 'checkout'> | null;
  onGot: () => Promise<void>;
  onClose: () => void;
  /** Only shows what is inside, without a way to buy it. */
  lookOnly?: boolean;
};

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const count = (many: number, word: string) =>
  `${NUMBERS[many] ?? many} ${word}${many === 1 ? '' : 's'}`;

const animalsOf = (pack: PackThings) =>
  pack.species.map((id) => FISH_SPECIES[id as FishSpeciesId]).filter(Boolean);

/** The first theme with up to two of the animals swimming in it. */
export function PackScene({ pack }: { pack: PackThings }) {
  return (
    <span className="pack-scene">
      <img src={packPicture(pack, 'scenes')} alt="" />
      {animalsOf(pack)
        .slice(0, 2)
        .map((animal, index) => (
          <ModelSprite
            key={animal.id}
            species={animal.id}
            bodyColor={animal.bodyColor}
            finColor={animal.finColor}
            style={{ width: '38%', left: `${52 - index * 44}%`, top: `${26 - index * 12}%` }}
          />
        ))}
    </span>
  );
}

/** For example "Two themes, one animal and five decorations". */
export function packSummary({ themes, species, decorations }: PackThings) {
  const parts = [
    { many: themes.length, word: 'theme' },
    { many: species.length, word: 'animal' },
    { many: decorations.length, word: 'decoration' },
  ]
    .filter(({ many }) => many > 0)
    .map(({ many, word }, index) =>
      index === 0 ? count(many, word) : count(many, word).toLowerCase(),
    );
  const last = parts.pop() ?? '';
  return parts.length > 0 ? `${parts.join(', ')} and ${last}` : last;
}

function PackContents({ pack }: { pack: Pack }) {
  const themes = AQUARIUM_THEMES.filter((theme) =>
    (pack.themes as readonly string[]).includes(theme.id),
  );
  const animals = animalsOf(pack);

  return (
    <div className="pack-window">
      <PackScene pack={pack} />

      {themes.length > 0 && (
        <>
          <h3>{count(themes.length, 'theme')}</h3>
          <ul className="pack-window__themes">
            {themes.map((theme) => (
              <li key={theme.id}>
                <img src={theme.preview} alt="" />
                {theme.name}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>
        {animals.map((animal) => animal.name).join(', ')}
        {animals.length > 0 && pack.decorations.length > 0 && ' and '}
        {pack.decorations.length > 0 &&
          (animals.length > 0
            ? count(pack.decorations.length, 'decoration').toLowerCase()
            : count(pack.decorations.length, 'decoration'))}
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

function PackSum({ pack }: { pack: Pack }) {
  return (
    <div className="pack-window__sum">
      <img src={packPicture(pack)} alt="" />
      <span>
        <strong>{pack.name}</strong>
        One payment, no subscription
      </span>
      <strong>{formatPrice(pack.price)}</strong>
    </div>
  );
}

/** After paying: asks the server for the pack. Stripe has usually told it already. */
function FinishPayment({
  pack,
  sessionId,
  onGot,
  onClose,
}: Pick<Props, 'pack' | 'onGot' | 'onClose'> & { sessionId: string }) {
  const [message, setMessage] = useState('');
  const [tries, setTries] = useState(0);
  const got = useRef({ onGot, onClose });
  useEffect(() => {
    got.current = { onGot, onClose };
  });

  useEffect(() => {
    let cancelled = false;
    async function finish() {
      try {
        const { status } = await packsApi.finishCheckout(sessionId);
        if (cancelled) return;
        if (status === 'got') {
          await got.current.onGot();
          if (!cancelled) got.current.onClose();
        } else if (status === 'waiting') {
          setMessage('Your payment is on its way. The pack is yours as soon as it arrives.');
        } else {
          setMessage('This payment was refunded, so you do not have the pack.');
        }
      } catch {
        if (!cancelled) setMessage('Could not check your payment. If you paid, it is not lost.');
      }
    }
    void finish();
    return () => {
      cancelled = true;
    };
  }, [sessionId, tries]);

  return (
    <Modal
      open
      size="small"
      title={message ? pack.name : `Getting ${pack.name}`}
      onClose={onClose}
      footer={
        message && (
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setMessage('');
                setTries(tries + 1);
              }}
            >
              Check again
            </Button>
            <Button onClick={onClose}>Close</Button>
          </>
        )
      }
    >
      <div className="pack-window">
        <PackSum pack={pack} />
        {message ? (
          <p role="status">{message}</p>
        ) : (
          <span className="ui-skeleton ui-skeleton--text" role="status" aria-label="One moment" />
        )}
      </div>
    </Modal>
  );
}

/** What is in a pack, and then the step where a grown-up confirms. */
export function PackWindow({
  pack,
  returnTo,
  cameBack = null,
  onGot,
  onClose,
  lookOnly: isOwned = false,
}: Props) {
  // The stores want what is sold in an app to go through them, which it can't yet.
  const lookOnly = isOwned || inPhoneApp();
  const [confirming, setConfirming] = useState(
    !lookOnly && cameBack !== null && !cameBack.error && !cameBack.checkout,
  );
  const [access, setAccess] = useState<PackAccess | null>(null);
  const proof = access?.proof ?? null;
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => signInProblem(cameBack?.error ?? null));

  // Asked anew each time, because a sign-in is good for a short while and one pack.
  useEffect(() => {
    if (!confirming) return;
    let cancelled = false;
    packsApi.access().then(
      (next) => !cancelled && setAccess(next),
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

  // The Back button of the payment page can bring this page back as it was left.
  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  const close = () => {
    if (!busy) onClose();
  };

  async function getPack(event?: FormEvent) {
    event?.preventDefault();
    if (busy || (proof === 'password' && !password)) return;
    setBusy(true);
    setError('');
    try {
      const { url } = await packsApi.get(
        pack.id,
        returnTo,
        proof === 'password' ? password : undefined,
      );
      if (url) {
        window.location.assign(url);
        return;
      }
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

  if (cameBack?.checkout?.startsWith('cs_')) {
    return (
      <FinishPayment pack={pack} sessionId={cameBack.checkout} onGot={onGot} onClose={onClose} />
    );
  }

  if (!confirming) {
    return (
      <Modal
        open
        title={pack.name}
        onClose={close}
        footer={
          !lookOnly && (
            <Button
              onClick={() => {
                setError('');
                setConfirming(true);
              }}
            >
              Get it for {formatPrice(pack.price)}
            </Button>
          )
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
            ? `Sign in again to get ${pack.name}.`
            : undefined
      }
      onClose={close}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={close}>
            Cancel
          </Button>
          {proof === 'sign-in' ? (
            <SignInButtons
              names={access?.signIns ?? []}
              returnTo={returnTo}
              errorPath={returnTo}
              onError={setError}
            />
          ) : (
            <Button
              disabled={busy || proof === null || (proof === 'password' && !password)}
              onClick={() => void getPack()}
            >
              {busy ? 'Please wait…' : access?.payments ? 'Go to payment' : 'Get the pack'}
            </Button>
          )}
        </>
      }
    >
      <div className="pack-window">
        <PackSum pack={pack} />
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
        {/* Until real payments are allowed. */}
        <p className="pack-window__note">
          {access?.payments
            ? 'This is a test, so no money is charged. On the next page, use the card number 4242 4242 4242 4242 with any future date and any code.'
            : 'This is a test: payments are not connected, so nothing is charged.'}{' '}
          We ask every time, so children can&apos;t buy by accident.
        </p>
      </div>
    </Modal>
  );
}
