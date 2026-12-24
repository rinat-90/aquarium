import { useState } from 'react';
import { PACKS, type Pack } from '@aquarium/aquarium-engine/packs';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { packsApi, type Packs } from '../../lib/packs-api';

/** The packs a person has. Hidden while there are none. */
export function ProfilePacks({ packs }: { packs: Packs }) {
  const [returning, setReturning] = useState<Pack | null>(null);
  const owned = PACKS.filter((pack) => packs.open && packs.owned.includes(pack.id));

  if (owned.length === 0) return null;

  return (
    <section className="profile-packs" aria-labelledby="profile-packs-title">
      <h2 id="profile-packs-title">Packs</h2>
      <ul>
        {owned.map((pack) => (
          <li key={pack.id}>
            <img src={`/themes/${pack.themes[0]}.webp`} alt="" />
            <span>{pack.name}</span>
            {packs.paid[pack.id] !== 'too-late' && (
              <Button
                variant="ghost"
                aria-label={`Give back ${pack.name}`}
                onClick={() => setReturning(pack)}
              >
                Give back
              </Button>
            )}
          </li>
        ))}
      </ul>

      {returning && (
        <ConfirmModal
          title={`Give back ${returning.name}?`}
          message={`${
            packs.paid[returning.id] ? 'You get all of your money back within a few days. ' : ''
          }Aquariums with a theme from this pack change to Sunken Ship. The animals and decorations in them stay.`}
          confirmLabel="Give back"
          onConfirm={async () => {
            await packsApi.giveBack(returning.id);
            await packs.refresh();
          }}
          onClose={() => setReturning(null)}
        />
      )}
    </section>
  );
}
