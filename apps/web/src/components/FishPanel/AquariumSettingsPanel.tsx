import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';

import { guestLink } from '../../lib/guest-api';
import { Button } from '../ui/Button';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Icon } from '../ui/Icon';
import { SwitchRow } from '../ui/SwitchRow';
import { Skeleton } from '../ui/Skeleton';
import { errorText, msg, t } from '../../i18n';
import '../FishPanel/FishPanel.css';
import './AquariumSettingsPanel.css';

type BroadcastStatus = 'loading' | 'live' | 'paused' | 'disconnected' | 'offline' | 'error';

const BROADCAST_TEXT: Record<BroadcastStatus, string> = {
  live: msg('On TV now.'),
  paused: msg('Paused. Resume it without scanning the code again.'),
  disconnected: msg('The TV is off or offline. It resumes when the TV is back.'),
  offline: msg('No TV is showing this aquarium.'),
  loading: msg('Checking your TV…'),
  error: msg("Couldn't check your TV."),
};

type AquariumSettingsPanelProps = {
  open: boolean;
  onClose: () => void;
  name: string;
  fishCount: number;
  onRename: (name: string) => Promise<void>;
  broadcastStatus: BroadcastStatus;
  onReleaseAll: () => Promise<void>;
  onDelete: () => Promise<void>;
  onStartBroadcast: () => Promise<void>;
  onEndBroadcast: () => Promise<void>;
  /** Null while guests are not allowed. */
  guestCode: string | null;
  onSetGuests: (open: boolean) => Promise<void>;
  tvSound: boolean;
  onTvSound: (on: boolean) => void;
};

export function AquariumSettingsPanel({
  open,
  onClose,
  name,
  fishCount,
  onRename,
  broadcastStatus,
  onReleaseAll,
  onDelete,
  onStartBroadcast,
  onEndBroadcast,
  guestCode,
  onSetGuests,
  tvSound,
  onTvSound,
}: AquariumSettingsPanelProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const [draftName, setDraftName] = useState(name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dangerAction, setDangerAction] = useState<'release' | 'delete' | null>(null);

  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  async function handleBroadcastAction() {
    if (broadcastBusy || !['live', 'paused', 'disconnected', 'offline'].includes(broadcastStatus)) {
      return;
    }

    setBroadcastBusy(true);
    setBroadcastError(null);

    try {
      if (broadcastStatus === 'live') {
        await onEndBroadcast();
      } else {
        await onStartBroadcast();
      }
    } catch (err) {
      setBroadcastError(errorText(err, t('Failed to update TV broadcast.')));
    } finally {
      setBroadcastBusy(false);
    }
  }

  const broadcastKnown =
    broadcastStatus === 'live' ||
    broadcastStatus === 'paused' ||
    broadcastStatus === 'disconnected' ||
    broadcastStatus === 'offline';

  const canDelete = broadcastStatus === 'offline' && !saving;

  useEffect(() => {
    if (!open) return;

    setDraftName(name);
    setError(null);
  }, [open, name]);

  const trimmedName = draftName.trim();

  const canSave = trimmedName.length > 0 && trimmedName !== name && !saving;

  /** Returns whether the name is saved, so that Done can keep the panel open. */
  async function handleSaveName(): Promise<boolean> {
    if (saving || !trimmedName) return false;
    if (trimmedName === name) return true;

    setSaving(true);
    setError(null);

    try {
      await onRename(trimmedName);
      return true;
    } catch (err) {
      setError(errorText(err, t('Failed to rename aquarium.')));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleDone() {
    if (await handleSaveName()) onClose();
    else if (!trimmedName) setError(t('Please enter an aquarium name.'));
  }

  const [guestsBusy, setGuestsBusy] = useState(false);
  const [guestsError, setGuestsError] = useState<string | null>(null);

  async function handleGuests() {
    setGuestsBusy(true);
    setGuestsError(null);

    try {
      await onSetGuests(!guestCode);
    } catch (err) {
      setGuestsError(errorText(err, t('Could not change guest access.')));
    } finally {
      setGuestsBusy(false);
    }
  }

  useEffect(() => {
    if (!open) return;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;

      const elements = panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );

      if (!elements?.length) return;

      const first = elements[0];
      const last = elements[elements.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;

      if (previousFocus instanceof HTMLElement) {
        previousFocus.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fish-panel aquarium-settings-panel">
      <button
        type="button"
        className="fish-panel__backdrop"
        aria-label={t('Close aquarium settings')}
        tabIndex={-1}
        onClick={onClose}
      />

      <aside
        ref={panelRef}
        className="fish-panel__sidebar aquarium-settings__sidebar"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="fish-panel__header">
          <div className="fish-panel__heading">
            <h2 id={titleId}>{t('Settings')}</h2>
          </div>

          <button
            ref={closeRef}
            type="button"
            className="ui-icon-button"
            aria-label={t('Close aquarium settings')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="fish-panel__body">
          <section className="fish-panel__section">
            <label className="ui-label" htmlFor="aquarium-settings-name">
              {t('Name##aquarium')}
            </label>
            <div className="fish-panel__field">
              <input
                id="aquarium-settings-name"
                className="ui-input"
                value={draftName}
                maxLength={50}
                disabled={saving}
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    void handleSaveName();
                  }
                }}
              />
              {(canSave || saving) && (
                <Button disabled={saving} onClick={() => void handleSaveName()}>
                  {saving ? t('Saving…') : t('Save')}
                </Button>
              )}
            </div>
            {error && (
              <p className="ui-error" role="alert">
                {error}
              </p>
            )}
          </section>

          <section className="fish-panel__section">
            <h3>{t('Guests')}</h3>
            <p>
              {guestCode
                ? t(
                    'Guests scan this code here or on your TV. They can feed the fish and draw their own. Turning guests off ends this code.',
                  )
                : t(
                    'Show a code on your TV. Anyone who scans it can feed the fish and draw their own, without an account.',
                  )}
            </p>
            <Button variant="secondary" disabled={guestsBusy} onClick={() => void handleGuests()}>
              {guestsBusy
                ? t('Please wait…')
                : guestCode
                  ? t('Turn guests off')
                  : t('Let guests in')}
            </Button>
            {guestCode && (
              <div className="aquarium-settings__guest-code">
                <QRCodeSVG value={guestLink(guestCode)} size={176} title={t('Code for guests')} />
              </div>
            )}
            {guestsError && (
              <p className="ui-error" role="alert">
                {guestsError}
              </p>
            )}
          </section>

          <section className="fish-panel__section">
            <h3>{t('TV')}</h3>
            <p className={broadcastStatus === 'live' ? 'aquarium-settings__live' : undefined}>
              {broadcastStatus === 'loading' ? (
                <>
                  <span className="ui-visually-hidden">{t(BROADCAST_TEXT.loading)}</span>
                  <Skeleton shape="text" width="12em" />
                </>
              ) : (
                t(BROADCAST_TEXT[broadcastStatus])
              )}
            </p>
            {broadcastKnown && broadcastStatus !== 'offline' && (
              <>
                <SwitchRow label={t('Water sounds')} on={tvSound} onChange={onTvSound} />
                {tvSound && <p>{t('If the TV is silent, press any button on its remote once.')}</p>}
              </>
            )}
            {broadcastKnown && (
              <Button
                variant="secondary"
                disabled={broadcastBusy}
                onClick={() => void handleBroadcastAction()}
              >
                {broadcastBusy
                  ? t('Please wait…')
                  : broadcastStatus === 'live'
                    ? t('Pause')
                    : broadcastStatus === 'paused' || broadcastStatus === 'disconnected'
                      ? t('Resume')
                      : t('Show on TV')}
              </Button>
            )}
            {broadcastError && (
              <p className="ui-error" role="alert">
                {broadcastError}
              </p>
            )}
          </section>

          <section className="fish-panel__section">
            <h3>{t('Remove##section')}</h3>
            <div className="fish-panel__field">
              <Button
                variant="danger"
                disabled={fishCount === 0 || saving}
                onClick={() => setDangerAction('release')}
              >
                {t('Move all fish to the album')}
              </Button>
              <Button
                variant="danger"
                disabled={!canDelete}
                onClick={() => setDangerAction('delete')}
              >
                {t('Delete aquarium')}
              </Button>
            </div>

            {broadcastStatus !== 'offline' && (
              <p role="status">
                {broadcastKnown
                  ? t(
                      'To delete this aquarium, disconnect its TV on the TV page first. Pausing is not enough.',
                    )
                  : t('You can delete this aquarium once we know whether a TV is showing it.')}
              </p>
            )}
          </section>
        </div>

        <footer className="fish-panel__footer">
          <Button disabled={saving} onClick={() => void handleDone()}>
            {t('Done')}
          </Button>
        </footer>
      </aside>

      {dangerAction === 'release' && (
        <ConfirmModal
          title={t('Move all fish to the album?')}
          message={t(
            '“{name}” will be empty. You can put fish back from the album, one at a time.',
            { name },
          )}
          confirmLabel={t('Move all fish')}
          onConfirm={onReleaseAll}
          onClose={() => setDangerAction(null)}
        />
      )}
      {dangerAction === 'delete' && (
        <ConfirmModal
          title={t('Delete this aquarium?')}
          message={
            fishCount > 0
              ? t(
                  '“{name}” and its decorations will be gone for good. Its fish stay in the album.',
                  { name },
                )
              : t('“{name}” and its decorations will be gone for good.', { name })
          }
          confirmLabel={t('Delete aquarium')}
          requiredText={name}
          onConfirm={onDelete}
          onClose={() => setDangerAction(null)}
        />
      )}
    </div>,
    document.body,
  );
}
