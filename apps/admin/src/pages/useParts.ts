import { useCallback, useEffect, useRef, useState } from 'react';
import type { Part } from '../lib/admin-api';
import { reportError } from '@aquarium/web/src/lib/report-error';

/** A long list that arrives in parts. A new `load` starts it over, so keep it between renders. */
export function useParts<Item>(load: (skip: number) => Promise<Part<Item>>) {
  const [list, setList] = useState<Part<Item> | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // An answer to an earlier question must not replace a later one.
  const question = useRef(0);

  const ask = useCallback(
    (known: Item[]) => {
      const current = ++question.current;
      return load(known.length).then(
        (part) => {
          if (current !== question.current) return;
          setFailed(false);
          setList({ total: part.total, items: [...known, ...part.items] });
        },
        (error: unknown) => {
          if (current !== question.current) return;
          reportError(error);
          setFailed(true);
        },
      );
    },
    [load],
  );

  const reload = useCallback(() => ask([]), [ask]);

  useEffect(() => {
    void reload();
    const questions = question;
    return () => {
      questions.current += 1;
    };
  }, [reload]);

  return {
    list,
    failed,
    reload,
    retry: () => {
      setFailed(false);
      setList(null);
      return reload();
    },
    loadingMore,
    loadMore: async () => {
      setLoadingMore(true);
      await ask(list?.items ?? []);
      setLoadingMore(false);
    },
  };
}
