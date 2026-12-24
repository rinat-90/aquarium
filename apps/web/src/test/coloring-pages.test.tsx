import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const useSession = vi.hoisted(() => vi.fn());
vi.mock('../lib/auth-client', () => ({ authClient: { useSession } }));
const list = vi.hoisted(() => vi.fn());
vi.mock('../lib/aquarium-api', () => ({ aquariumApi: { list }, fishApi: {} }));

import { writeColoringHtml } from '../../server/coloring-html';
import {
  FISH_TEMPLATES,
  getFishTemplateAssets,
} from '../lib/image-processing/fishTemplateRegistry';
import { BringToLifePage } from '../pages/ColoringPages/BringToLifePage';
import { ColoringPage } from '../pages/ColoringPages/ColoringPage';
import { ColoringPagesPage } from '../pages/ColoringPages/ColoringPagesPage';

window.scrollTo = vi.fn();

function open(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/coloring-pages', element: <ColoringPagesPage /> },
      { path: '/coloring-pages/:id', element: <ColoringPage /> },
      { path: '/coloring-pages/:id/scan', element: <BringToLifePage how="scan" /> },
      { path: '*', element: null },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

afterEach(() => vi.restoreAllMocks());

describe('coloring pages', () => {
  it('has every file for every page', () => {
    for (const { id } of FISH_TEMPLATES) {
      for (const file of Object.values(getFishTemplateAssets(id))) {
        expect(existsSync(`public${file}`), file).toBe(true);
      }
      expect(existsSync(`public/fish-templates/previews/${id}.jpg`), id).toBe(true);
    }
  });

  it('lists every page and prints the chosen one', () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    open('/coloring-pages');
    expect(screen.getAllByRole('listitem')).toHaveLength(FISH_TEMPLATES.length);
    fireEvent.click(screen.getByRole('link', { name: 'Seahorse' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Seahorse coloring page');
    fireEvent.click(screen.getByRole('button', { name: 'Print it' }));
    expect(print).toHaveBeenCalledOnce();
  });

  it('scans a page without an account', () => {
    useSession.mockReturnValue({ data: null, isPending: false });
    open('/coloring-pages/betta/scan');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Scan your betta');
    expect(screen.getByRole('button', { name: 'Use the camera' })).toBeEnabled();
    expect(screen.queryByText('My own drawing')).toBeNull();
  });

  it('takes somebody with an account to the aquarium used last', async () => {
    useSession.mockReturnValue({ data: { user: {} }, isPending: false });
    list.mockResolvedValue([
      { id: 'old', isDefault: true, lastUsedAt: null },
      { id: 'new', isDefault: false, lastUsedAt: '2026-12-24T00:00:00Z' },
    ]);
    const router = open('/coloring-pages/betta/scan');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/fish/create/scan'));
    expect(router.state.location.search).toBe('?aquariumId=new&page=betta');
  });

  it('gives each page its own title and lists it in the sitemap', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'coloring-'));
    try {
      writeFileSync(join(dist, 'index.html'), readFileSync('index.html'));
      await writeColoringHtml(dist);
      const page = readFileSync(join(dist, 'coloring-pages/sea-turtle.html'), 'utf8');
      expect(page).toContain(
        '<title>Sea turtle coloring page: free printable PDF | Drawarium</title>',
      );
      expect(page).toContain('href="https://drawarium.app/coloring-pages/sea-turtle"');
      expect(page.match(/<title>/g)).toHaveLength(1);
      const sitemap = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
      expect(sitemap.match(/<loc>/g)).toHaveLength(FISH_TEMPLATES.length + 2);
    } finally {
      rmSync(dist, { recursive: true });
    }
  });
});
