import { useState, type ReactNode } from 'react';
import { Button } from '@aquarium/web/src/components/ui/Button';
import { ConfirmModal } from '@aquarium/web/src/components/ui/ConfirmModal';
import { adminApi, type FamilyFish, type SharedFish } from '../lib/admin-api';
import { apiFishCredit } from '@aquarium/web/src/lib/fish-credit';
import { AlbumPicture } from '@aquarium/web/src/pages/AlbumPage/AlbumPicture';

type AnyFish = FamilyFish | SharedFish;

type AdminFishGridProps<Fish extends AnyFish> = {
  fish: Fish[];
  /** Where the fish is, or whose it is. */
  describe: (fish: Fish) => ReactNode;
  onChange: () => Promise<void>;
};

/** Pictures of fish, each with what can be done about it. */
export function AdminFishGrid<Fish extends AnyFish>({
  fish,
  describe,
  onChange,
}: AdminFishGridProps<Fish>) {
  const [asking, setAsking] = useState<{ fish: Fish; about: 'link' | 'fish' } | null>(null);

  return (
    <>
      <ul className="admin-fish">
        {fish.map((item) => (
          <li key={item.id}>
            <AlbumPicture fish={item} getTexture={adminApi.getTexture} />
            <strong>{item.name}</strong>
            {apiFishCredit(item) && <span>{apiFishCredit(item)}</span>}
            <span>{describe(item)}</span>
            <div>
              {item.shareCode && (
                <Button
                  variant="ghost"
                  aria-label={`Stop sharing ${item.name}`}
                  onClick={() => setAsking({ fish: item, about: 'link' })}
                >
                  Stop sharing
                </Button>
              )}
              <Button
                variant="ghost"
                aria-label={`Delete ${item.name}`}
                onClick={() => setAsking({ fish: item, about: 'fish' })}
              >
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {asking && (
        <ConfirmModal
          title={
            asking.about === 'link'
              ? `Stop sharing ${asking.fish.name}?`
              : `Delete ${asking.fish.name} for good?`
          }
          message={
            asking.about === 'link'
              ? 'The link stops working and never works again. The fish stays with the family, and they can create a new link.'
              : "The fish and its drawing will be gone from the family's aquarium and album. This can't be undone."
          }
          confirmLabel={asking.about === 'link' ? 'Stop sharing' : 'Delete for good'}
          onConfirm={async () => {
            await (asking.about === 'link'
              ? adminApi.stopSharing(asking.fish.id)
              : adminApi.deleteFish(asking.fish.id));
            await onChange();
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
