import { useState } from 'react';
import type { OtherSignIn } from '../../lib/other-sign-ins';
import { SignInButtons } from '../SignInButtons/SignInButtons';
import { Modal } from '../ui/Modal';

type SignInAgainProps = {
  names: OtherSignIn[];
  /** What happens after signing in, and that nothing happened yet. */
  description: string;
  returnTo: string;
  email?: string;
  onClose: () => void;
};

/** For people without a password: a fresh sign-in shows that it is them. */
export function SignInAgain({ names, description, returnTo, email, onClose }: SignInAgainProps) {
  const [error, setError] = useState('');

  return (
    <Modal
      open
      size="small"
      title="Is it you?"
      description={description}
      onClose={onClose}
      footer={
        <SignInButtons
          names={names}
          returnTo={returnTo}
          errorPath={returnTo}
          email={email}
          onError={setError}
        />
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
