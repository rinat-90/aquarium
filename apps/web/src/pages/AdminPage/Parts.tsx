import type { ReactNode } from 'react';
import { AdminListSkeleton } from '../../components/skeletons/PageSkeletons';
import { Button } from '../../components/ui/Button';
import type { Part } from '../../lib/admin-api';
import type { useParts } from './useParts';

type PartsProps<Item> = {
  parts: ReturnType<typeof useParts<Item>>;
  /** Shown instead of an empty list. */
  empty: string;
  children: (list: Part<Item>) => ReactNode;
};

/** A list from useParts, with what is shown before it, instead of it and after it. */
export function Parts<Item>({ parts, empty, children }: PartsProps<Item>) {
  const { list, failed, retry, loadMore, loadingMore } = parts;

  if (failed) return <LoadFailed onRetry={() => void retry()} />;
  if (!list) return <AdminListSkeleton />;
  if (list.items.length === 0) return <p className="admin-note">{empty}</p>;

  return (
    <>
      {children(list)}
      {list.items.length < list.total && (
        <Button variant="secondary" disabled={loadingMore} onClick={() => void loadMore()}>
          {loadingMore ? 'Loading…' : 'Show more'}
        </Button>
      )}
    </>
  );
}

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <p>This didn&apos;t load. Check your connection and try again.</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}
