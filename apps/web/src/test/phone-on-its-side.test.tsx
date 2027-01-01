import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileAquariumViewer } from '../components/AquariumRemote/MobileAquariumViewer';
import { useIsPhone } from '../hooks/useIsPhone';
import { DEFAULT_AQUARIUM_CUSTOMIZATION } from '../features/aquarium-customization/types';

vi.mock('../components/Aquarium3D/ThreeAquariumView', () => ({ ThreeAquariumView: () => null }));

afterEach(() => vi.unstubAllGlobals());

describe('a phone on its side', () => {
  it('is turned by the app only while an aquarium fills the screen', () => {
    const messages: unknown[] = [];
    vi.stubGlobal('ReactNativeWebView', {
      postMessage: (message: string) => messages.push(JSON.parse(message)),
    });
    const { unmount } = render(
      <MobileAquariumViewer
        loading={false}
        fish={[]}
        appearance={DEFAULT_AQUARIUM_CUSTOMIZATION}
        feedSequence={0}
        onTv={false}
        viewRef={null}
        onTouch={vi.fn()}
        onWaterSound={vi.fn()}
        sound={false}
        onSound={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(messages).toEqual([{ type: 'landscape', on: true }]);
    unmount();
    expect(messages.at(-1)).toEqual({ type: 'landscape', on: false });
  });

  it('follows the screen when it changes', () => {
    let matches = false;
    let changed = () => {};
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return matches;
      },
      addEventListener: (_: string, listener: () => void) => (changed = listener),
      removeEventListener: vi.fn(),
    }));
    const Page = () => <p>{useIsPhone() ? 'phone' : 'computer'}</p>;
    render(<Page />);
    expect(screen.getByText('computer')).toBeInTheDocument();
    matches = true;
    act(() => changed());
    expect(screen.getByText('phone')).toBeInTheDocument();
  });
});
