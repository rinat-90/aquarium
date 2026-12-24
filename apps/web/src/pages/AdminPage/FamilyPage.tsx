import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { SignInAgain } from '../../components/SignInAgain/SignInAgain';
import { AdminListSkeleton } from '../../components/skeletons/PageSkeletons';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { accountApi } from '../../lib/account-api';
import { adminApi, type FamilyDetails, type FamilyFish } from '../../lib/admin-api';
import { ApiError } from '../../lib/api-client';
import { googleProblem } from '../../lib/google-sign-in';
import { reportError } from '../../lib/report-error';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import { AdminFishGrid } from './AdminFishGrid';
import { countOf, dayOf, nameOf } from './admin-text';
import { LoadFailed } from './Parts';
import { PurchaseList } from './PurchaseList';

const SIGN_IN_NAMES: Record<string, string> = { credential: 'Password', google: 'Google' };

/** One account: what it has, and what the owner of the site can do about it. */
export function FamilyPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [family, setFamily] = useState<FamilyDetails | null>(null);
  const [problem, setProblem] = useState<'failed' | 'not-found' | null>(null);

  const load = useCallback(
    () =>
      adminApi.family(id).then(
        (loaded) => {
          setFamily(loaded);
          setProblem(null);
        },
        (error: unknown) => {
          if (error instanceof ApiError && error.status === 404) {
            setProblem('not-found');
          } else {
            reportError(error);
            setProblem('failed');
          }
        },
      ),
    [id],
  );

  useEffect(() => void load(), [load]);

  if (problem === 'not-found') return <ErrorPage notFound />;
  if (problem === 'failed') {
    return (
      <LoadFailed
        onRetry={() => {
          setProblem(null);
          void load();
        }}
      />
    );
  }
  if (!family) return <AdminListSkeleton />;

  return (
    <>
      <div className="page-head">
        <h1>{nameOf(family)}</h1>
        <p>{family.email}</p>
      </div>

      {family.blockedAt && <p className="admin-warning">Blocked since {dayOf(family.blockedAt)}</p>}

      <dl className="admin-facts">
        <Fact name="Joined">{dayOf(family.createdAt)}</Fact>
        <Fact name="Last used">{family.lastUsedAt ? dayOf(family.lastUsedAt) : 'Never'}</Fact>
        <Fact name="Aquariums">{family.aquariumCount.toLocaleString()}</Fact>
        <Fact name="Fish">{family.fishCount.toLocaleString()}</Fact>
        <Fact name="Signs in with">
          {family.signsInWith.map((way) => SIGN_IN_NAMES[way] ?? way).join(' and ') || 'Nothing'}
        </Fact>
        <Fact name="Email">{family.emailVerified ? 'Confirmed' : 'Not confirmed'}</Fact>
      </dl>

      {family.purchases.length > 0 && (
        <section className="admin-section">
          <h2>Payments</h2>
          <PurchaseList purchases={family.purchases} onChange={load} />
        </section>
      )}

      {family.fishCount > 0 && <Drawings family={family} onChange={load} />}

      {family.isYou ? (
        <p className="admin-note admin-section">
          This is your own account. You can delete it in your profile.
        </p>
      ) : (
        <Control family={family} onChange={load} />
      )}
    </>
  );
}

function Fact({ name, children }: { name: string; children: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

type FamilyProps = { family: FamilyDetails; onChange: () => Promise<void> };

/** Closed until asked for. The Privacy page promises that we look only when there is a reason. */
function Drawings({ family, onChange }: FamilyProps) {
  const [fish, setFish] = useState<FamilyFish[] | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    setOpening(true);
    setError('');
    try {
      setFish(await adminApi.familyFish(family.id));
    } catch (problem) {
      reportError(problem);
      setError('The fish didn’t load. Please try again.');
    } finally {
      setOpening(false);
    }
  }

  return (
    <section className="admin-section">
      <h2>Fish</h2>
      {fish ? (
        <AdminFishGrid
          fish={fish}
          describe={(item) => item.aquariumName ?? 'Only in the album'}
          onChange={async () => {
            await open();
            await onChange();
          }}
        />
      ) : (
        <>
          <p className="admin-note">
            These drawings are private. Open them only to help this family or to check a complaint.
          </p>
          <Button variant="secondary" disabled={opening} onClick={() => void open()}>
            {opening ? 'Opening…' : `Show ${countOf(family.fishCount, 'fish', 'fish')}`}
          </Button>
        </>
      )}
      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function Control({ family, onChange }: FamilyProps) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [asking, setAsking] = useState<'block' | 'password' | 'word' | 'sign-in' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => googleProblem(params.get('error')));

  const name = nameOf(family);
  const paid = family.purchases.filter((purchase) => !purchase.refundedAt).length;
  const close = () => setAsking(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch {
      setError('That did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const startDeleting = () =>
    run(async () => {
      const { needsPassword, needsSignIn } = await accountApi.checkDeletion();
      setAsking(needsSignIn ? 'sign-in' : needsPassword ? 'password' : 'word');
    });

  return (
    <section className="admin-section admin-control">
      {family.blockedAt ? (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await adminApi.unblock(family.id);
              await onChange();
            })
          }
        >
          Unblock
        </Button>
      ) : (
        <Button variant="secondary" disabled={busy} onClick={() => setAsking('block')}>
          Block
        </Button>
      )}
      <Button variant="danger" disabled={busy} onClick={() => void startDeleting()}>
        Delete account
      </Button>
      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}

      {asking === 'block' && (
        <ConfirmModal
          title={`Block ${name}?`}
          message="They are signed out and can't sign in again. Their shared links and guest codes stop working until you unblock them. Their TVs disconnect and have to be paired again. Nothing else is lost."
          confirmLabel="Block"
          onConfirm={async () => {
            await adminApi.block(family.id);
            await onChange();
          }}
          onClose={close}
        />
      )}

      {asking === 'sign-in' && (
        <SignInAgain
          description="Before deleting someone's account, sign in again. Nothing is deleted yet."
          returnTo={`/admin/families/${encodeURIComponent(family.id)}`}
          onClose={close}
        />
      )}

      {(asking === 'password' || asking === 'word') && (
        <ConfirmModal
          title={`Delete ${name}'s account?`}
          message={`Everything in ${family.email} will be deleted for good: aquariums, the album and all drawings. This can't be undone.${
            paid > 0
              ? ` They paid for ${countOf(paid, 'pack', 'packs')}, and deleting does not give the money back.`
              : ''
          }`}
          confirmLabel="Delete account"
          {...(asking === 'password' ? { askPassword: true } : { requiredText: 'delete' })}
          onConfirm={async (typed) => {
            await adminApi.deleteFamily(family.id, asking === 'password' ? typed : undefined);
            await navigate('/admin/families', { replace: true });
          }}
          onClose={close}
        />
      )}
    </section>
  );
}
