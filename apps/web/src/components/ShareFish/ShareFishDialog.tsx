import { useEffect, useState } from 'react';

import { fishApi } from '../../lib/aquarium-api';
import { mapApiFish } from '../../lib/mapApiFish';
import { reportError } from '../../lib/report-error';
import { shareApi, shareLink } from '../../lib/share-api';
import { shareOrDownload } from '../../lib/share-file';
import type { CreatedFish } from '../../types/fish';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { Loading, Skeleton } from '../ui/Skeleton';
import { FishFilm } from './FishFilm';
import { makeSharePicture } from './makeSharePicture';
import { videoType } from './videoSupport';
import { t } from '../../i18n';
import './ShareFish.css';

type File = { blob: Blob; url: string };

/** A link for a blob that is let go together with the dialog. */
function useFile() {
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => () => void (file && URL.revokeObjectURL(file.url)), [file]);
  return [
    file,
    (blob: Blob | null) => setFile(blob && { blob, url: URL.createObjectURL(blob) }),
  ] as const;
}

type Props = { fishId: string; name: string; onClose: () => void };

/** Show one fish to people outside the family: as a link, a picture or a short video. */
export function ShareFishDialog({ fishId, name, onClose }: Props) {
  const [fish, setFish] = useState<CreatedFish | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [picture, setPicture] = useFile();
  const [video, setVideo] = useFile();
  const [filming, setFilming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canFilm] = useState(videoType);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const saved = await fishApi.get(fishId);
      const mapped = await mapApiFish(saved);
      const made = await makeSharePicture(mapped);
      if (cancelled) return;
      setCode(saved.shareCode);
      setFish(mapped);
      setPicture(made);
    }
    load().catch((reason: unknown) => {
      if (cancelled) return;
      reportError(reason);
      setError(t('The picture could not be made. Close this and try again.'));
    });
    return () => {
      cancelled = true;
    };
    // setPicture is new on every render and does the same thing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fishId]);

  async function run(action: () => Promise<void>, problem: string) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    setError(null);
    try {
      await action();
    } catch (reason) {
      reportError(reason);
      setError(problem);
    } finally {
      setBusy(false);
    }
  }

  const createLink = () =>
    run(async () => {
      if (picture) setCode((await shareApi.start(fishId, picture.blob)).shareCode);
    }, t("The link wasn't created. Check your connection and try again."));

  const stopSharing = () =>
    run(async () => {
      await shareApi.stop(fishId);
      setCode(null);
      setNote(t('The link no longer works. Chats may still show the picture they already have.'));
    }, t('Sharing is still on. Check your connection and try again.'));

  const copyLink = (link: string) =>
    run(async () => {
      await navigator.clipboard.writeText(link);
      setNote(t('Link copied'));
    }, t('Your browser did not allow copying. Select the link and copy it.'));

  async function sendLink(link: string) {
    try {
      await navigator.share({ title: t('Meet {name}', { name }), url: link });
    } catch (reason) {
      // Closing the share sheet is not a problem.
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) await copyLink(link);
    }
  }

  const save = (file: File, kind: 'picture' | 'video') =>
    run(
      async () => {
        const ending = file.blob.type === 'video/webm' ? 'webm' : 'mp4';
        await shareOrDownload(file.blob, `drawarium-fish.${kind === 'picture' ? 'jpg' : ending}`);
      },
      kind === 'picture'
        ? t("The picture wasn't saved. Try again.")
        : t("The video wasn't saved. Try again."),
    );

  const link = code && shareLink(code);
  const canSend = typeof navigator.share === 'function';

  return (
    <Modal open size="small" title={t('Share {name}', { name })} onClose={onClose}>
      <div className="share-fish">
        {filming && fish && canFilm ? (
          <FishFilm
            fish={fish}
            type={canFilm}
            onDone={(blob) => {
              setVideo(blob);
              setFilming(false);
            }}
            onFail={(reason) => {
              reportError(reason);
              setFilming(false);
              setError(
                t("The video wasn't made. Keep this page open while it films, and try again."),
              );
            }}
          />
        ) : video ? (
          <video
            className="share-fish__video"
            src={video.url}
            aria-label={t('{name} swimming', { name })}
            autoPlay
            loop
            muted
            playsInline
          />
        ) : picture ? (
          <img
            className="share-fish__picture"
            src={picture.url}
            alt={t('{name} in front of a sunken ship', { name })}
            width={1200}
            height={630}
          />
        ) : (
          !error && (
            <Loading label={t('Making the picture…')}>
              <Skeleton shape="tank" className="share-fish__picture" />
            </Loading>
          )
        )}

        {picture && !filming && (
          <>
            <div className="share-fish__files">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void save(picture, 'picture')}
              >
                <Icon name="download" size={18} />
                {t('Save picture')}
              </Button>
              {video ? (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void save(video, 'video')}
                >
                  <Icon name="download" size={18} />
                  {t('Save video')}
                </Button>
              ) : (
                canFilm && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setNote(null);
                      setError(null);
                      setFilming(true);
                    }}
                  >
                    <Icon name="camera" size={18} />
                    {t('Make a video')}
                  </Button>
                )
              )}
            </div>

            <p className="share-fish__who">
              {t(
                "Anyone with the link can see this fish and its name. They won't see who drew it or your aquarium.",
              )}
            </p>

            {link ? (
              <>
                <input
                  className="ui-input"
                  readOnly
                  value={link}
                  aria-label={t('Link to this fish')}
                  onFocus={(event) => event.target.select()}
                />
                <div className="share-fish__link">
                  {canSend && (
                    <Button disabled={busy} onClick={() => void sendLink(link)}>
                      <Icon name="share" size={18} />
                      {t('Send link')}
                    </Button>
                  )}
                  <Button
                    variant={canSend ? 'secondary' : 'primary'}
                    disabled={busy}
                    onClick={() => void copyLink(link)}
                  >
                    {t('Copy link')}
                  </Button>
                </div>
                <Button variant="ghost" disabled={busy} onClick={() => void stopSharing()}>
                  {t('Stop sharing')}
                </Button>
              </>
            ) : (
              <Button disabled={busy} onClick={() => void createLink()}>
                {busy ? t('Creating…') : t('Create a link')}
              </Button>
            )}
          </>
        )}

        {note && (
          <p className="ui-success" role="status">
            {note}
          </p>
        )}
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
