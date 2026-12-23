import { describe, expect, it } from 'vitest';
import {
  loadAquariumPage,
  loadAquariumsPage,
  loadCreateFishPage,
  pageLoaderFor,
} from '../app/page-loaders';

describe('page loading', () => {
  it('picks the code to fetch early from the address', () => {
    expect(pageLoaderFor('/')).toBe(loadAquariumsPage);
    expect(pageLoaderFor('/aquariums/')).toBe(loadAquariumsPage);
    expect(pageLoaderFor('/aquariums/abc')).toBe(loadAquariumPage);
    expect(pageLoaderFor('/fish/create')).toBe(loadCreateFishPage);
    expect(pageLoaderFor('/tv')).toBeNull();
    expect(pageLoaderFor('/aquariums/edit/abc')).toBeNull();
  });
});
