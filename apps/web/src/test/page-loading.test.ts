import { describe, expect, it } from 'vitest';
import {
  loadAlbumPage,
  loadAquariumPage,
  loadAquariumsPage,
  loadCreateFishPage,
  loadLandingPage,
  loadSignInPage,
  pageLoaderFor,
} from '../app/page-loaders';
import { rememberSignedIn } from '../lib/signed-in-hint';

describe('page loading', () => {
  it('picks the code to fetch early from the address', () => {
    expect(pageLoaderFor('/')).toBe(loadLandingPage);
    rememberSignedIn(true);
    expect(pageLoaderFor('/')).toBe(loadAquariumsPage);
    rememberSignedIn(false);
    expect(pageLoaderFor('/aquariums/')).toBe(loadAquariumsPage);
    expect(pageLoaderFor('/aquariums/abc')).toBe(loadAquariumPage);
    expect(pageLoaderFor('/album')).toBe(loadAlbumPage);
    expect(pageLoaderFor('/fish/create')).toBe(loadCreateFishPage);
    expect(pageLoaderFor('/login')).toBe(loadSignInPage);
    expect(pageLoaderFor('/signup')).toBe(loadSignInPage);
    expect(pageLoaderFor('/tv')).toBeNull();
    expect(pageLoaderFor('/aquariums/edit/abc')).toBeNull();
  });
});
