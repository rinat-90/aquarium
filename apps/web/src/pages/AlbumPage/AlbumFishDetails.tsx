import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router';

import { FishLife } from '../../components/FishLife/FishLife';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { Icon } from '../../components/ui/Icon';
import { Modal } from '../../components/ui/Modal';
import { aquariumsWithRoom } from '../../lib/album';
import { fishApi, type ApiAquarium, type ApiFish } from '../../lib/aquarium-api';
import { apiFishCredit } from '../../lib/fish-credit';
import { loadShareFishDialog } from '../../components/ShareFish/load-share-fish-dialog';
import { AlbumPicture } from './AlbumPicture';
import { errorText, formatDate, t } from '../../i18n';

const ShareFishDialog = lazy(loadShareFishDialog);

type Props = {
  fish: ApiFish;
  aquariums: ApiAquarium[];
  onDeleted: (id: string) => void;
  onClose: () => void;
};

export function AlbumFishDetails({ fish, aquariums, onDeleted, onClose }: Props) {
  const navigate = useNavigate();
  const [choices] = useState(() => aquariumsWithRoom(aquariums, fish.size));
  const [destinationId, setDestinationId] = useState(choices[0]?.id ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const home = aquariums.find((aquarium) => aquarium.id === fish.aquariumId);
  const made = formatDate(fish.createdAt, { dateStyle: 'long' });
  const credit = apiFishCredit(fish);

  const watch = (aquariumId: string) =>
    navigate(`/aquariums/${encodeURIComponent(aquariumId)}?watch=1`);

  async function putInAquarium() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fishApi.update(fish.id, { aquariumId: destinationId });
      watch(destinationId);
    } catch (err) {
      setError(errorText(err, t('The fish could not move in. Try again.')));
      setBusy(false);
    }
  }

  // Shown instead of the details, so Escape and Tab belong to one dialog.
  if (confirmingDelete) {
    return (
      <ConfirmModal
        title={t('Delete {name} for good?', { name: fish.name })}
        message={
          home
            ? t(
                "The fish and its picture will be gone, also from “{aquarium}”. This can't be undone.",
                { aquarium: home.name },
              )
            : t("The fish and its picture will be gone. This can't be undone.")
        }
        confirmLabel={t('Delete for good')}
        onConfirm={async () => {
          await fishApi.deletePermanently(fish.id);
          onDeleted(fish.id);
        }}
        onClose={() => setConfirmingDelete(false)}
      />
    );
  }

  if (sharing) {
    return (
      <Suspense fallback={null}>
        <ShareFishDialog fishId={fish.id} name={fish.name} onClose={() => setSharing(false)} />
      </Suspense>
    );
  }

  return (
    <Modal
      open
      title={fish.name}
      description={credit ? `${credit}, ${made}` : t('Made {date}', { date: made })}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={() => setConfirmingDelete(true)}>
            <Icon name="trash" size={18} />
            {t('Delete')}
          </Button>
          {home ? (
            <Button onClick={() => watch(home.id)}>{t('Watch it swim')}</Button>
          ) : (
            <Button disabled={busy || !destinationId} onClick={() => void putInAquarium()}>
              {busy ? t('Moving in…') : t('Put in aquarium')}
            </Button>
          )}
        </>
      }
    >
      <div className="album-details">
        <AlbumPicture fish={fish} />
        <FishLife fish={fish} />
        {home ? (
          <p>{t('Swimming in {aquarium}', { aquarium: home.name })}</p>
        ) : choices.length === 0 ? (
          <p>
            {t(
              'None of your aquariums has room for this fish. Move another one to the album first, or make a new aquarium.',
            )}
          </p>
        ) : choices.length === 1 ? (
          <p>{t('It will swim in {aquarium}', { aquarium: choices[0].name })}</p>
        ) : (
          <div>
            <label className="ui-label" htmlFor="album-destination">
              {t('Where should it swim?')}
            </label>
            <select
              id="album-destination"
              className="ui-native-select"
              value={destinationId}
              disabled={busy}
              onChange={(event) => setDestinationId(event.target.value)}
            >
              {choices.map((aquarium) => (
                <option key={aquarium.id} value={aquarium.id}>
                  {aquarium.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <Button variant="secondary" disabled={busy} onClick={() => setSharing(true)}>
          <Icon name="share" size={18} />
          {t('Share')}
        </Button>
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
