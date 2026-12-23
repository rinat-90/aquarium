import { describe, expect, it } from 'vitest';
import {
  loadAquariumPage,
  loadAquariumsPage,
  loadCreateFishPage,
  pageLoaderFor,
} from '../app/page-loaders';
import { cacheControlFor } from '../../vite.config';

describe('page loading', () => {
  it('picks the code to fetch early from the address', () => {
    expect(pageLoaderFor('/')).toBe(loadAquariumsPage);
    expect(pageLoaderFor('/aquariums/')).toBe(loadAquariumsPage);
    expect(pageLoaderFor('/aquariums/abc')).toBe(loadAquariumPage);
    expect(pageLoaderFor('/fish/create')).toBe(loadCreateFishPage);
    expect(pageLoaderFor('/tv')).toBeNull();
    expect(pageLoaderFor('/aquariums/edit/abc')).toBeNull();
  });

  it('keeps built files, but never the page that replaces a missing one', () => {
    expect(cacheControlFor('/assets/index-abc.js', 'text/javascript')).toContain('immutable');
    expect(cacheControlFor('/assets/gone.js', 'text/html')).toBeNull();
    expect(cacheControlFor('/themes/sunny-reef.webp', 'image/webp')).toContain('max-age=3600');
    expect(cacheControlFor('/sw.js', 'text/javascript')).toBeNull();
    expect(cacheControlFor('/fish/abc/texture', 'image/png')).toBeNull();
  });
});
