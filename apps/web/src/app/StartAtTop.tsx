import { useLayoutEffect } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

/**
 * Shows a newly opened page from its top. The browser would keep the position of
 * the page before. Going back is left alone, so people return to where they were.
 */
export function StartAtTop() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();

  useLayoutEffect(() => {
    if (navigation !== NavigationType.Pop) window.scrollTo(0, 0);
    // Only another page counts, not a change in the rest of the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return null;
}
