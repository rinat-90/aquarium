import { Link, useNavigate } from 'react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { authClient } from '../../lib/auth-client';
import { aquariumApi } from '../../lib/aquarium-api';
import { visitsApi } from '../../lib/visits-api';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { InstallHint } from '../../components/InstallHint/InstallHint';
import { ProfileSkeleton } from '../../components/skeletons/PageSkeletons';
import { usePacks } from '../../lib/packs-api';
import { DeleteAccount } from './DeleteAccount';
import { ProfilePacks } from './ProfilePacks';
import './ProfilePage.css';

type ProfileUser = {
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt?: string | Date;
};

export function ProfilePage() {
  const navigate = useNavigate();
  const packs = usePacks();

  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [changingEmail, setChangingEmail] = useState(false);
  const [changeEmailMessage, setChangeEmailMessage] = useState('');
  const [changeEmailError, setChangeEmailError] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verificationError, setVerificationError] = useState('');

  const [user, setUser] = useState<ProfileUser | null>(null);
  const [name, setName] = useState('');
  const [aquariumCount, setAquariumCount] = useState<number | null>(null);
  const [fishCount, setFishCount] = useState<number | null>(null);
  const [ownsSite, setOwnsSite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        // Fetch current account data after an email verification callback.
        // Do not use the potentially stale cookie-cached session here.
        const result = await authClient.getSession({
          query: { disableCookieCache: true },
        });

        if (result.error) {
          throw new Error(result.error.message ?? 'Failed to load profile');
        }

        const sessionUser = result.data?.user;

        if (!sessionUser) {
          throw new Error('Your session has expired.');
        }

        if (!cancelled) {
          setUser({
            name: sessionUser.name,
            email: sessionUser.email,
            emailVerified: sessionUser.emailVerified,
            createdAt: sessionUser.createdAt,
          });

          setName(sessionUser.name);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load profile');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    async function loadStatistics() {
      try {
        const aquariums = await aquariumApi.list();

        if (cancelled) return;

        setAquariumCount(aquariums.length);
        setFishCount(aquariums.reduce((total, aquarium) => total + aquarium.fish.length, 0));
      } catch {
        // The counts are a nicety: the page works without them.
      }
    }

    void loadProfile();
    void loadStatistics();
    visitsApi.access().then(
      ({ allowed }) => !cancelled && setOwnsSite(allowed),
      // The page also opens by its address.
      () => undefined,
    );

    // Verification links may return to an already-open profile tab.
    // Re-read the account when the tab becomes active again.
    const refreshOnFocus = () => {
      void loadProfile();
    };
    const refreshOnVisibility = () => {
      if (document.visibilityState === 'visible') void loadProfile();
    };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnVisibility);
    };
  }, []);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();

    if (!user || !trimmedName || trimmedName.length > 100 || trimmedName === user.name || saving) {
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      const result = await authClient.updateUser({
        name: trimmedName,
      });

      if (result.error) {
        throw new Error(result.error.message ?? 'Failed to update profile');
      }

      setUser((previous) => (previous ? { ...previous, name: trimmedName } : previous));

      setName(trimmedName);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  }

  const initials = user?.name?.trim().charAt(0).toUpperCase() || 'U';

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      })
    : '';

  async function handleResendVerification() {
    if (!user || user.emailVerified || sendingVerification) return;
    setSendingVerification(true);
    setVerificationMessage('');
    setVerificationError('');

    try {
      const result = await authClient.sendVerificationEmail({
        email: user.email,
        callbackURL: `${window.location.origin}/profile`,
      });
      if (result.error) {
        throw new Error(result.error.message ?? 'Unable to send verification email');
      }
      setVerificationMessage('Verification email sent. Please check your inbox.');
    } catch {
      setVerificationError('Unable to send verification email. Please try again.');
    } finally {
      setSendingVerification(false);
    }
  }

  async function handleChangeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || changingEmail) return;
    const nextEmail = newEmail.trim().toLowerCase();
    if (!nextEmail || nextEmail === user.email.toLowerCase()) {
      setChangeEmailError('Enter a different email address.');
      return;
    }
    setChangingEmail(true);
    setChangeEmailError('');
    setChangeEmailMessage('');
    try {
      const result = await authClient.changeEmail({
        newEmail: nextEmail,
        callbackURL: `${window.location.origin}/profile`,
      });
      if (result.error) throw new Error(result.error.message ?? 'Unable to change email');
      setChangeEmailMessage(
        'Verification email sent to your new address. Open that email and click Verify My Email to complete the change.',
      );
      setEditingEmail(false);
      setNewEmail('');
    } catch (err) {
      setChangeEmailError(err instanceof Error ? err.message : 'Unable to change email.');
    } finally {
      setChangingEmail(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;

    setSigningOut(true);
    setSignOutError(null);

    try {
      const result = await authClient.signOut({});

      if (result.error) {
        throw new Error(result.error.message ?? 'Failed to sign out');
      }

      navigate('/login', { replace: true });
    } catch (err) {
      setSignOutError(err instanceof Error ? err.message : 'Failed to sign out');
    } finally {
      setSigningOut(false);
    }
  }

  if (loading) {
    return <ProfileSkeleton />;
  }

  const nameChanged = name.trim() !== '' && name.trim() !== user?.name;

  return (
    <div className="profile-page">
      <header className="profile-head">
        <span className="profile-avatar" aria-hidden="true">
          {initials}
        </span>
        <div>
          <h1>{user?.name ?? 'Profile'}</h1>
          <p>
            {aquariumCount !== null && fishCount !== null && (
              <>
                {aquariumCount} {aquariumCount === 1 ? 'aquarium' : 'aquariums'}, {fishCount} fish
                {memberSince && ', '}
              </>
            )}
            {memberSince && `since ${memberSince}`}
          </p>
        </div>
      </header>

      <form className="profile-row" onSubmit={(event) => void handleSave(event)}>
        <label className="ui-label" htmlFor="profile-name">
          Name
        </label>
        <div className="profile-row__field">
          <input
            id="profile-name"
            className="ui-input"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setSuccess(false);
            }}
            maxLength={100}
            required
            disabled={saving || !user}
          />
          {(nameChanged || saving) && (
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          )}
        </div>
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
        {success && (
          <p className="ui-success" role="status">
            Name saved.
          </p>
        )}
      </form>

      <form className="profile-row" onSubmit={(event) => void handleChangeEmail(event)}>
        <label className="ui-label" htmlFor={editingEmail ? 'profile-new-email' : 'profile-email'}>
          {editingEmail ? 'New email' : 'Email'}
        </label>
        <div className="profile-row__field">
          {editingEmail ? (
            <>
              <input
                id="profile-new-email"
                className="ui-input"
                type="email"
                autoComplete="email"
                autoFocus
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
                required
              />
              <Button type="submit" disabled={changingEmail || !newEmail.trim()}>
                {changingEmail ? 'Sending…' : 'Continue'}
              </Button>
              <Button
                variant="ghost"
                disabled={changingEmail}
                onClick={() => {
                  setEditingEmail(false);
                  setNewEmail('');
                  setChangeEmailError('');
                }}
              >
                Cancel
              </Button>
            </>
          ) : (
            <>
              <input id="profile-email" className="ui-input" value={user?.email ?? ''} readOnly />
              <Button
                variant="secondary"
                disabled={!user}
                onClick={() => {
                  setEditingEmail(true);
                  setChangeEmailError('');
                  setChangeEmailMessage('');
                }}
              >
                Change
              </Button>
            </>
          )}
        </div>
        {editingEmail && <p className="profile-hint">We will send a link to the new address.</p>}
        {changeEmailMessage && (
          <p className="ui-success" role="status">
            {changeEmailMessage}
          </p>
        )}
        {changeEmailError && (
          <p className="ui-error" role="alert">
            {changeEmailError}
          </p>
        )}
        {user && !user.emailVerified && !editingEmail && (
          <div className="profile-verify">
            <p>This email address isn't verified yet.</p>
            <Button
              variant="secondary"
              onClick={() => void handleResendVerification()}
              disabled={sendingVerification}
            >
              {sendingVerification ? 'Sending…' : 'Send the link again'}
            </Button>
            {verificationMessage && (
              <p className="ui-success" role="status">
                {verificationMessage}
              </p>
            )}
            {verificationError && (
              <p className="ui-error" role="alert">
                {verificationError}
              </p>
            )}
          </div>
        )}
      </form>

      <ProfilePacks packs={packs} />

      <InstallHint />

      <div className="profile-actions">
        {ownsSite && (
          <Link className="ui-button ui-button--secondary" to="/visitors">
            Visitors
          </Link>
        )}
        <Link className="ui-button ui-button--secondary" to="/feedback">
          Send feedback
        </Link>
        <Button variant="secondary" onClick={() => void handleSignOut()} disabled={signingOut}>
          <Icon name="signout" size={18} />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </div>
      {signOutError && (
        <p className="ui-error" role="alert">
          {signOutError}
        </p>
      )}

      {user && <DeleteAccount email={user.email} hasPacks={packs.open && packs.owned.length > 0} />}
    </div>
  );
}
