import { useState, type FormEvent } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

type ConfirmModalProps = {
  title: string;
  /** What will be lost, in one or two sentences. */
  message: string;
  /** Names the action, the same way as the button that opened this. */
  confirmLabel: string;
  /** When set, the person types this text before the action unlocks. */
  requiredText?: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
};

/** Asks before something that cannot be undone. Render it only while it is open. */
export function ConfirmModal({
  title,
  message,
  confirmLabel,
  requiredText,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unlocked = requiredText === undefined || typed.trim() === requiredText.trim();

  async function confirm() {
    if (busy || !unlocked) return;

    setBusy(true);
    setError(null);

    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void confirm();
  }

  return (
    <Modal
      open
      size="small"
      title={title}
      description={message}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={busy || !unlocked} onClick={() => void confirm()}>
            {busy ? 'Please wait…' : confirmLabel}
          </Button>
        </>
      }
    >
      {requiredText !== undefined && (
        <form className="ui-confirm" onSubmit={handleSubmit}>
          <label className="ui-label" htmlFor="confirm-modal-text">
            Type “{requiredText}” to confirm
          </label>
          <input
            id="confirm-modal-text"
            className="ui-input"
            value={typed}
            autoComplete="off"
            disabled={busy}
            onChange={(event) => setTyped(event.target.value)}
          />
        </form>
      )}
      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
