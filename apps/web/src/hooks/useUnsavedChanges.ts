import { useCallback, useEffect } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router';

/** Asks before leaving the page while there are unsaved changes. */
export function useUnsavedChanges(unsaved: boolean) {
  const leaving = useBlocker(
    ({ currentLocation, nextLocation }) =>
      unsaved && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (leaving.state !== 'blocked') return;
    if (window.confirm('Leave without saving your changes?')) leaving.proceed();
    else leaving.reset();
  }, [leaving]);

  useBeforeUnload(
    useCallback(
      (event) => {
        if (unsaved) event.preventDefault();
      },
      [unsaved],
    ),
  );
}
