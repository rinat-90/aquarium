import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALWAYS_FREE, type Pack } from '@aquarium/aquarium-engine/packs';
import { FISH_SPECIES } from '../config/fishSpecies';
import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../features/aquarium-customization/types';
import { AQUARIUM_THEMES } from '../features/aquarium-customization/themeRegistry';
import { keepTrial, readPackReturn, readTrial, withoutPackReturn } from '../lib/pack-trial';

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  get: vi.fn(),
  finish: vi.fn(),
  social: vi.fn(async () => ({ error: null })),
}));
vi.mock('../lib/packs-api', async (original) => {
  const module = await original<typeof import('../lib/packs-api')>();
  Object.assign(module.packsApi, {
    access: mocks.access,
    get: mocks.get,
    finishCheckout: mocks.finish,
  });
  return module;
});
vi.mock('../lib/auth-client', () => ({ authClient: { signIn: { social: mocks.social } } }));

const { AquariumAppearanceEditor } =
  await import('../components/AquariumAppearanceEditor/AquariumAppearanceEditor');
const { PackWindow } = await import('../components/PackWindow/PackWindow');

const { packSummary } = await import('../components/PackWindow/PackWindow');
const { ShopPage } = await import('../pages/ShopPage/ShopPage');

const pack = (id: string, name: string, things: Partial<Pack>): Pack => ({
  id,
  name,
  price: 499,
  themes: [],
  species: [],
  decorations: [],
  ...things,
});
const lostWorlds = pack('lost-worlds', 'Lost Worlds', {
  themes: ['sunken-city', 'sunken-ruins'],
  species: ['octopus'],
  decorations: ['temple', 'statue', 'step-temple', 'ruin-column', 'ruin-arch'],
});
const nightGlow = pack('night-glow', 'Night Glow', { themes: ['glowing-reef', 'midnight-sea'] });
const PACKS = [lostWorlds, nightGlow];
const NOTHING = { themes: [], species: [], decorations: [] };

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn();
  vi.clearAllMocks();
});
afterEach(cleanup);

it('names things that exist as always free, and the first theme among them', () => {
  const themes = AQUARIUM_THEMES.map((theme) => theme.id);
  for (const id of ALWAYS_FREE.themes) expect(themes).toContain(id);
  expect(ALWAYS_FREE.themes).toContain(themes[0]);
  for (const id of ALWAYS_FREE.species) expect(FISH_SPECIES).toHaveProperty(id);
});

it('says in words what is in a pack', () => {
  expect(packSummary(lostWorlds)).toBe('Two themes, one animal and five decorations');
  expect(packSummary(nightGlow)).toBe('Two themes');
  expect(packSummary(NOTHING)).toBe('');
});

describe('decorating with packs', () => {
  const onSeePack = vi.fn();
  const onSave = vi.fn();

  function open(owned: string[] | null, saved: Partial<AquariumCustomization> = {}) {
    const start = { ...DEFAULT_AQUARIUM_CUSTOMIZATION, themeId: 'sunny-reef', ...saved };
    function Editor() {
      const [value, setValue] = useState<AquariumCustomization>(start);
      return (
        <AquariumAppearanceEditor
          open
          value={value}
          onChange={setValue}
          onClose={() => {}}
          onSave={onSave}
          saving={false}
          saveError={null}
          themes={AQUARIUM_THEMES}
          packs={
            owned ? { packs: PACKS, hidden: NOTHING, owned, saved: start, onSeePack } : undefined
          }
        />
      );
    }
    render(<Editor />);
  }
  const button = (name: string | RegExp) => screen.getByRole('button', { name });

  it('shows no trace of packs to people who do not have them yet', () => {
    open(null);
    expect(screen.queryByText('From packs')).toBeNull();
    fireEvent.click(button('Sunken City'));
    expect(button('Save')).toBeTruthy();
  });

  it('lets a theme be tried, and offers the pack instead of saving', () => {
    open([]);
    expect(screen.getByText('From packs')).toBeTruthy();
    // Children see these lists, so prices are only on the pack itself.
    expect(document.body.textContent).not.toContain('$');

    fireEvent.click(button(/^Sunken City/));
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    fireEvent.click(button('See pack'));
    expect(onSeePack).toHaveBeenCalledWith(lostWorlds);

    fireEvent.click(button('Winter Sea'));
    fireEvent.click(button('Save'));
    expect(onSave).toHaveBeenCalledOnce();
  });

  it('does the same for decorations', () => {
    open([]);
    fireEvent.click(screen.getByRole('tab', { name: 'Decorations' }));
    fireEvent.click(button('Add Statue'));
    expect(button('See pack')).toBeTruthy();
    fireEvent.click(button('Remove'));
    expect(button('Save')).toBeTruthy();
  });

  it('keeps the saved theme free, and everything in a pack that is there', () => {
    open(['night-glow'], { themeId: 'sunken-city' });
    fireEvent.click(button('Glowing Reef'));
    expect(button('Save')).toBeTruthy();
    fireEvent.click(button('Sunken City'));
    expect(button('Save')).toBeTruthy();
    fireEvent.click(button(/^Sunken Ruins/));
    expect(button('See pack')).toBeTruthy();
  });
});

it('leaves out what waits in a hidden pack, except the theme in use', () => {
  const show = (themeId: string) =>
    render(
      <AquariumAppearanceEditor
        open
        value={{ ...DEFAULT_AQUARIUM_CUSTOMIZATION, themeId }}
        onChange={() => {}}
        onClose={() => {}}
        onSave={() => {}}
        saving={false}
        saveError={null}
        themes={AQUARIUM_THEMES}
        packs={{
          packs: [],
          hidden: { ...NOTHING, themes: ['winter-sea'] },
          owned: [],
          saved: { ...DEFAULT_AQUARIUM_CUSTOMIZATION, themeId },
          onSeePack: () => {},
        }}
      />,
    );
  show('sunny-reef');
  expect(screen.queryByText('Winter Sea')).toBeNull();
  cleanup();
  show('winter-sea');
  expect(screen.getByText('Winter Sea')).toBeTruthy();
});

describe('the shop', () => {
  const access = { open: true, packs: PACKS, hidden: NOTHING, owned: ['night-glow'], paid: {} };
  const visit = (address = '/shop') =>
    render(
      <MemoryRouter initialEntries={[address]}>
        <ShopPage />
      </MemoryRouter>,
    );

  it('shows the packs without prices, and the price inside one', async () => {
    mocks.access.mockResolvedValue(access);
    visit();
    const card = await screen.findByRole('button', { name: /Lost Worlds/ });
    expect(document.body.textContent).not.toContain('$');
    fireEvent.click(card);
    expect(screen.getByRole('button', { name: 'Get it for $4.99' })).toBeTruthy();
  });

  it('does not sell a pack twice', async () => {
    mocks.access.mockResolvedValue(access);
    visit();
    fireEvent.click(await screen.findByRole('button', { name: /Night Glow.*You have it/ }));
    expect(screen.getByRole('dialog', { name: 'Night Glow' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Get it/ })).toBeNull();
  });

  it('finishes a payment when the person comes back', async () => {
    mocks.access.mockResolvedValue(access);
    mocks.finish.mockResolvedValue({ status: 'got' });
    visit('/shop?pack=lost-worlds&checkout=cs_test_1');
    await waitFor(() => expect(mocks.finish).toHaveBeenCalledWith('cs_test_1'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('is not there for people who do not see packs', async () => {
    mocks.access.mockResolvedValue({ ...access, open: false, packs: [] });
    visit();
    expect(await screen.findByText('This page swam away')).toBeTruthy();
  });

  it('can try again when it did not load', async () => {
    mocks.access.mockRejectedValueOnce(new Error('offline'));
    visit();
    mocks.access.mockResolvedValue(access);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /Lost Worlds/ })).toBeTruthy();
  });
});

describe('getting a pack', () => {
  const RETURN_TO = '/aquariums/a?decorate=1&pack=lost-worlds';
  const onGot = vi.fn(async () => {});
  const onClose = vi.fn();
  const show = (props = {}) =>
    render(
      <PackWindow
        pack={lostWorlds}
        returnTo={RETURN_TO}
        onGot={onGot}
        onClose={onClose}
        {...props}
      />,
    );

  it('shows what is inside, then asks a grown-up for the password', async () => {
    mocks.access.mockResolvedValue({ open: true, owned: [], proof: 'password' });
    mocks.get.mockRejectedValueOnce(new Error('That is not your password. Try again.'));
    show();
    const dialog = screen.getByRole('dialog', { name: 'Lost Worlds' });
    expect(within(dialog).getByText('Two themes')).toBeTruthy();
    expect(within(dialog).getByText('Octopus and five decorations')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Get it for $4.99' }));

    const field = await screen.findByLabelText('Password');
    const get = screen.getByRole<HTMLButtonElement>('button', { name: 'Get the pack' });
    expect(get.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'secret' } });
    fireEvent.click(get);
    expect((await screen.findByRole('alert')).textContent).toContain('not your password');
    expect(onGot).not.toHaveBeenCalled();

    mocks.get.mockResolvedValueOnce({ url: null });
    fireEvent.click(screen.getByRole('button', { name: 'Get the pack' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.get).toHaveBeenLastCalledWith('lost-worlds', RETURN_TO, 'secret');
    expect(onGot).toHaveBeenCalledOnce();
  });

  it('sends people without a password to Google, and goes on when they come back', async () => {
    mocks.access.mockResolvedValue({
      open: true,
      owned: [],
      proof: 'sign-in',
      signIns: ['google'],
    });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Get it for $4.99' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(mocks.social).toHaveBeenCalledWith(
      expect.objectContaining({
        callbackURL: `${window.location.origin}/aquariums/a?decorate=1&pack=lost-worlds`,
      }),
    );
    cleanup();

    mocks.access.mockResolvedValue({ open: true, owned: [], proof: 'nothing' });
    show({ cameBack: { error: null, checkout: null } });
    await waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Get the pack' }).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Get the pack' }));
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith('lost-worlds', RETURN_TO, undefined),
    );
  });

  it('goes to the payment page when packs are paid for, and says it is a test', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    mocks.access.mockResolvedValue({ open: true, owned: [], proof: 'nothing', payments: true });
    mocks.get.mockResolvedValue({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Get it for $4.99' }));
    expect(await screen.findByText(/no money is charged.*4242/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go to payment' }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1'),
    );
    expect(onGot).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('opens the pack after paying', async () => {
    mocks.finish.mockResolvedValue({ status: 'got' });
    show({ cameBack: { error: null, checkout: 'cs_test_1' } });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(mocks.finish).toHaveBeenCalledWith('cs_test_1');
    expect(onGot).toHaveBeenCalledOnce();
  });

  it('says so when the money is not there yet, and can look again', async () => {
    mocks.finish.mockResolvedValueOnce({ status: 'waiting' });
    show({ cameBack: { error: null, checkout: 'cs_test_1' } });
    expect(await screen.findByText(/on its way/)).toBeTruthy();
    expect(onGot).not.toHaveBeenCalled();
    mocks.finish.mockResolvedValueOnce({ status: 'got' });
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(onGot).toHaveBeenCalledOnce());
  });

  it('shows the pack again when the payment was canceled', () => {
    show({ cameBack: { error: null, checkout: 'canceled' } });
    expect(screen.getByRole('button', { name: 'Get it for $4.99' })).toBeTruthy();
    expect(mocks.finish).not.toHaveBeenCalled();
  });
});

it('keeps what was tried while the person is away, for the same aquarium', () => {
  const look = { ...DEFAULT_AQUARIUM_CUSTOMIZATION, themeId: 'sunken-city' };
  keepTrial({ aquariumId: 'a', look });
  expect(readTrial('b').look).toBeUndefined();
  expect(readTrial('a').look).toEqual(look);
});

it('reads where the person came back from, and cleans the address', () => {
  const params = new URLSearchParams('aquariumId=a&pack=big-reef&checkout=cs_test_1');
  expect(readPackReturn(params)).toMatchObject({ packId: 'big-reef', checkout: 'cs_test_1' });
  expect(withoutPackReturn(params).toString()).toBe('aquariumId=a');
});
