import { useState } from 'react';
import { Link } from 'react-router';
import { findPack } from '@aquarium/aquarium-engine/packs';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { adminApi, type Purchase } from '../../lib/admin-api';
import { formatPrice } from '../../lib/packs-api';
import { dayOf, nameOf } from './admin-text';

type PurchaseListProps = {
  purchases: Purchase[];
  /** Says who paid. Not needed on the page of one family. */
  withFamily?: boolean;
  onChange: () => Promise<void>;
};

const packOf = (purchase: Purchase) =>
  purchase.packName ?? findPack(purchase.packId)?.name ?? purchase.packId;

export function PurchaseList({ purchases, withFamily = false, onChange }: PurchaseListProps) {
  const [refunding, setRefunding] = useState<Purchase | null>(null);

  return (
    <>
      <ul className="admin-payments">
        {purchases.map((purchase) => (
          <li key={purchase.id}>
            <div>
              <strong>
                {packOf(purchase)}
                {purchase.amount !== undefined && `, ${formatPrice(purchase.amount)}`}
              </strong>
              {withFamily && (
                <Link to={`/admin/families/${encodeURIComponent(purchase.user.id)}`}>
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
                aria-label={`Refund ${packOf(purchase)}`}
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
          title={`Refund ${packOf(refunding)}?`}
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
