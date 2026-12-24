import { adminApi } from '../../lib/admin-api';
import { Parts } from './Parts';
import { PurchaseList } from './PurchaseList';
import { useParts } from './useParts';

/** Every payment for a pack, the newest first. */
export function PaymentsPage() {
  const parts = useParts(adminApi.purchases);

  return (
    <>
      <div className="page-head">
        <h1>Payments</h1>
        <p>
          Only Stripe&apos;s test cards work for now, so no real money moves. Payments of deleted
          accounts are only in Stripe.
        </p>
      </div>
      <Parts parts={parts} empty="No payments yet.">
        {({ items }) => <PurchaseList purchases={items} withFamily onChange={parts.reload} />}
      </Parts>
    </>
  );
}
