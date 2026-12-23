import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/ui/Button';
import { createFish } from '../../lib/create-fish';
import { finishFirstFish } from '../../lib/finish-first-fish';
import { firstFishName, forgetFirstFish, type FirstFish } from '../../lib/first-fish';

/** The fish somebody drew before creating an account, ready to move in. */
export function WaitingFish({ fish, aquariumId }: { fish: FirstFish; aquariumId: string }) {
  const navigate = useNavigate();
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function moveIn() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await createFish(aquariumId, fish, 0);
      forgetFirstFish();
      navigate(await finishFirstFish(aquariumId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your fish wasn't saved. Try again.");
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="aquariums-welcome__waiting">
      <img src={fish.image} alt={`${firstFishName(fish)}, the fish you drew`} />
      <Button disabled={saving} onClick={() => void moveIn()}>
        {saving ? 'Moving in…' : 'Put it in my aquarium'}
      </Button>
      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
