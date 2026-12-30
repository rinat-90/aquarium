import { inPhoneApp, onAppTab, tellAppPage } from '../lib/phone-app';
import { router } from './router';

/** Keeps the app's tabs and its Back button in step with the page that is open. */
export function startPhoneApp() {
  if (!inPhoneApp()) return;
  document.documentElement.classList.add('in-phone-app');
  let path = '';
  const tell = (next: string) => {
    if (next !== path) tellAppPage((path = next));
  };
  tell(router.state.location.pathname);
  router.subscribe((state) => tell(state.location.pathname));
  onAppTab((next) => void router.navigate(next));
}
