import { useState } from 'react';
import { GoogleButton } from '../GoogleButton/GoogleButton';
import { Modal } from '../ui/Modal';

type SignInAgainProps = {
  /** What happens after signing in, and that nothing happened yet. */
  description: string;
  returnTo: string;
  email?: string;
  onClose: () => void;
};

/** For people without a password: a fresh sign-in shows that it is them. */
export function SignInAgain({ description, returnTo, email, onClose }: SignInAgainProps) {
  const [error, setError] = useState('');

  return (
    <Modal
      open
      size="small"
      title="Is it you?"
      description={description}
      onClose={onClose}
      footer={
        <GoogleButton returnTo={returnTo} errorPath={returnTo} email={email} onError={setError} />
      }
    >
      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
