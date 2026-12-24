import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@aquarium/web/src/components/ui/Button';
import { ConfirmModal } from '@aquarium/web/src/components/ui/ConfirmModal';
import { adminApi, type Purchase } from '../lib/admin-api';
import { formatPrice } from '@aquarium/web/src/lib/packs-api';
import { dayOf, nameOf } from './admin-text';

type PurchaseListProps = {
  purchases: Purchase[];
  /** Says who paid. Not needed on the page of one family. */
  withFamily?: boolean;
  onChange: () => Promise<void>;
};

export function PurchaseList({ purchases, withFamily = false, onChange }: PurchaseListProps) {
  const [refunding, setRefunding] = useState<Purchase | null>(null);

  return (
    <>
      <ul className="admin-payments">
        {purchases.map((purchase) => (
          <li key={purchase.id}>
            <div>
              <strong>
                {purchase.packName}, {formatPrice(purchase.amount)}
              </strong>
              {withFamily && (
                <Link to={`/families/${encodeURIComponent(purchase.user.id)}`}>
                  {nameOf(purchase.user)}
                </Link>
              )}
              <span>
                Paid {dayOf(purchase.createdAt)}
                {purchase.refundedAt && `, refunded ${dayOf(purchase.refundedAt)}`}
              </span>
            </div>
            {purchase.canRefund && (
              <Button
                variant="secondary"
                aria-label={`Refund ${purchase.packName}`}
                onClick={() => setRefunding(purchase)}
              >
                Refund
              </Button>
            )}
          </li>
        ))}
      </ul>

      {refunding && (
        <ConfirmModal
          title={`Refund ${refunding.packName}?`}
          message={`${nameOf(refunding.user)} gets all of the money back and loses the pack. Aquariums with a theme from it change to Sunken Ship. This can't be undone.`}
          confirmLabel="Refund"
          onConfirm={async () => {
            await adminApi.refund(refunding.id);
            await onChange();
          }}
          onClose={() => setRefunding(null)}
        />
      )}
    </>
  );
}
