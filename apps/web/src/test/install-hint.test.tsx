import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { InstallHint } from '../components/InstallHint/InstallHint';
import { listenForInstallPrompt } from '../lib/install-offer';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/159.0.0.0 Mobile Safari/537.36';
const COMPUTER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159.0.0.0';

const device = (userAgent: string) =>
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
const addButton = () => screen.queryByRole('button', { name: 'Add' });

function browserOffersInstall() {
  const prompt = vi.fn(async () => undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  act(() => void window.dispatchEvent(event));
  return { event, prompt };
}

beforeAll(listenForInstallPrompt);
beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => void window.dispatchEvent(new Event('appinstalled')));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('shows the steps on an iPhone', () => {
  device(IPHONE);
  render(<InstallHint />);
  fireEvent.click(addButton()!);
  expect(screen.getByRole('dialog').textContent).toContain('Add to Home Screen');
});

it("opens Android's own question and then goes away", async () => {
  device(ANDROID);
  render(<InstallHint />);
  expect(addButton()).toBeNull();
  const { event, prompt } = browserOffersInstall();
  expect(event.defaultPrevented).toBe(true);
  await act(async () => void fireEvent.click(addButton()!));
  expect(prompt).toHaveBeenCalledOnce();
  expect(addButton()).toBeNull();
});

it('leaves computers and the installed app alone', () => {
  device(COMPUTER);
  render(<InstallHint />);
  expect(browserOffersInstall().event.defaultPrevented).toBe(false);
  expect(addButton()).toBeNull();

  device(IPHONE);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(<InstallHint />);
  expect(addButton()).toBeNull();
});

it('stays closed on the main page but not in the profile', () => {
  device(IPHONE);
  const { unmount } = render(<InstallHint closable />);
  fireEvent.click(screen.getByRole('button', { name: 'Hide this' }));
  expect(addButton()).toBeNull();
  unmount();
  render(<InstallHint closable />);
  expect(addButton()).toBeNull();
  render(<InstallHint />);
  expect(addButton()).not.toBeNull();
});
