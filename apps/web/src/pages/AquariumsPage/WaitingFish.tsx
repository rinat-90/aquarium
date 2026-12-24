import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import type { ApiAquarium } from '../../lib/aquarium-api';
import { chooseAquarium } from '../../lib/choose-aquarium';
import { AQUARIUM_CAPACITY, createFish } from '../../lib/create-fish';
import { finishFirstFish } from '../../lib/finish-first-fish';
import { firstFishName, type FirstFish } from '../../lib/first-fish';
import { settleWaitingFish } from '../../lib/waiting-fish';

type Props = {
  fish: FirstFish;
  aquariums: ApiAquarium[];
  /** Lets the owner turn the fish away. A new account has nothing else to look at. */
  onDiscard?: () => void;
};

function hasRoom(aquarium: ApiAquarium, fish: FirstFish) {
  const used = aquarium.fish.reduce((total, { size }) => total + size * size, 0);
  return used + fish.size * fish.size <= AQUARIUM_CAPACITY + 0.0001;
}

/** The fish somebody made before signing in, ready to move in. */
export function WaitingFish({ fish, aquariums, onDiscard }: Props) {
  const navigate = useNavigate();
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);

  const open = aquariums.filter((aquarium) => hasRoom(aquarium, fish));
  const aquariumId = chooseAquarium(open, chosenId);

  async function moveIn() {
    if (savingRef.current || !aquariumId) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const residents = open.find((aquarium) => aquarium.id === aquariumId)?.fish.length ?? 0;
      await createFish(aquariumId, fish, residents);
      settleWaitingFish(fish);
      navigate(await finishFirstFish(aquariumId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your fish wasn't saved. Try again.");
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="aquariums-welcome__waiting">
      <img src={fish.image} alt={`${firstFishName(fish)}, the fish you made`} />
      <div className="aquariums-welcome__move">
        {open.length > 1 && (
          <label>
            It will live in
            <select
              className="ui-native-select"
              value={aquariumId}
              disabled={saving}
              onChange={(event) => setChosenId(event.target.value)}
            >
              {open.map((aquarium) => (
                <option key={aquarium.id} value={aquarium.id}>
                  {aquarium.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {open.length === 0 && (
          <p>There is no room in your aquariums. Move a fish to the album first.</p>
        )}
        <Button disabled={saving || !aquariumId} onClick={() => void moveIn()}>
          {saving ? 'Moving in…' : 'Put it in my aquarium'}
        </Button>
        {onDiscard && (
          <Button variant="ghost" disabled={saving} onClick={() => setDiscarding(true)}>
            Don&apos;t keep it
          </Button>
        )}
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {discarding && onDiscard && (
        <ConfirmModal
          title={`Delete ${fish.name?.trim() || 'this fish'}?`}
          message="It can't be brought back."
          confirmLabel="Delete"
          onConfirm={async () => {
            settleWaitingFish(fish);
            onDiscard();
          }}
          onClose={() => setDiscarding(false)}
        />
      )}
    </div>
  );
}
