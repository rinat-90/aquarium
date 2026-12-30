import type { OtherSignIn } from './other-sign-ins';
import { apiFetch } from './api-client';
import { forgetDrawingDraft } from './drawing-draft';
import { forgetFirstFish } from './first-fish';
import { forgetArtists } from './recent-artists';
import { rememberSignedIn } from './signed-in-hint';

type DeletionCheck = {
  needsPassword: boolean;
  /** There is no password, and the last sign-in was too long ago. */
  needsSignIn: boolean;
  /** Where this person can sign in without a password. */
  signIns: OtherSignIn[];
};

export const accountApi = {
  signInOptions: () => apiFetch<Record<OtherSignIn, boolean>>('/api/sign-in-options'),
  checkDeletion: () => apiFetch<DeletionCheck>('/api/account/deletion'),
  delete: (password?: string) =>
    apiFetch<void>('/api/account/delete', { method: 'POST', body: JSON.stringify({ password }) }),
};

/** Remove what this browser remembers about the person, and start over signed out. */
export function leaveDeletedAccount() {
  forgetDrawingDraft();
  forgetFirstFish();
  forgetArtists();
  rememberSignedIn(false);
  // A full load, so that no page keeps showing what was deleted.
  window.location.replace('/login?deleted=1');
}
