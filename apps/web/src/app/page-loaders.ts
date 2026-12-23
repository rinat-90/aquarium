import { wasSignedIn } from '../lib/signed-in-hint';

// The main pages, kept apart from the router so their code can be fetched early.
export const loadLandingPage = () =>
  import('../pages/LandingPage/LandingPage').then((module) => ({
    default: module.LandingPage,
  }));

export const loadAquariumsPage = () =>
  import('../pages/AquariumsPage/AquariumsPage').then((module) => ({
    default: module.AquariumsPage,
  }));

export const loadAquariumPage = () =>
  import('../pages/AquariumPage/AquariumPage').then((module) => ({
    default: module.AquariumPage,
  }));

export const loadAlbumPage = () =>
  import('../pages/AlbumPage/AlbumPage').then((module) => ({
    default: module.AlbumPage,
  }));

export const loadCreateFishPage = () =>
  import('../pages/CreateFishPage/CreateFishPage').then((module) => ({
    default: module.CreateFishPage,
  }));

export const loadAuthLayout = () =>
  import('../components/Auth/AuthLayout').then((module) => ({
    default: module.AuthLayout,
  }));

export const loadAuthScreen = () =>
  import('../components/Auth/AuthScreen').then((module) => ({
    default: module.AuthScreen,
  }));

/** The form is inside the layout. Together they arrive sooner than one after the other. */
export const loadSignInPage = () => Promise.all([loadAuthLayout(), loadAuthScreen()]);

// An early fetch is only a head start. If it fails, opening the page tries again.
const ignoreFailure = () => undefined;

export function pageLoaderFor(pathname: string) {
  const path = pathname.replace(/\/+$/, '');
  if (path === '') return wasSignedIn() ? loadAquariumsPage : loadLandingPage;
  if (path === '/login' || path === '/signup') return loadSignInPage;
  if (path === '/aquariums') return loadAquariumsPage;
  if (path === '/album') return loadAlbumPage;
  if (path === '/fish/create') return loadCreateFishPage;
  if (/^\/aquariums\/[^/]+$/.test(path)) return loadAquariumPage;
  return null;
}

/** Start fetching the code of the page being opened. */
export function preloadPageFor(pathname: string) {
  void pageLoaderFor(pathname)?.().catch(ignoreFailure);
}

/** Fetch the other main pages once the current one has settled. */
export function preloadMainPages(): () => void {
  const timer = window.setTimeout(() => {
    for (const load of [loadAquariumsPage, loadAlbumPage, loadCreateFishPage, loadAquariumPage]) {
      void load().catch(ignoreFailure);
    }
  }, 1500);
  return () => window.clearTimeout(timer);
}
