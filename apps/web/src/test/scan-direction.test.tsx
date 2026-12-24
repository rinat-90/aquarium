import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

const picture = 'data:image/png;base64,AAAA';
vi.mock('../lib/image-processing/cutOutDrawing', () => ({ cutOutDrawing: async () => picture }));
vi.mock('../lib/image-processing/enhanceScannedFish', () => ({
  enhanceScannedFish: async (image: string) => image,
}));
// The guess is wrong for some fish.
vi.mock('../lib/image-processing/detectFishOrientation', () => ({
  detectFishOrientation: async () => 'right',
}));

import { ScanPaperFish } from '../components/ScanPaperFish/ScanPaperFish';

it('corrects which way a scanned fish looks without turning the picture', async () => {
  URL.createObjectURL = () => 'blob:photo';
  URL.revokeObjectURL = () => undefined;
  const onFish = vi.fn(async () => undefined);
  render(
    <MemoryRouter>
      <ScanPaperFish onFish={onFish} />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Choose a fish drawing photo'), {
    target: { files: [new File(['x'], 'fish.jpg', { type: 'image/jpeg' })] },
  });
  expect(await screen.findByRole('button', { name: 'Right' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Left' }));
  fireEvent.click(screen.getByRole('button', { name: 'Watch it swim' }));
  await waitFor(() =>
    expect(onFish).toHaveBeenCalledWith(
      expect.objectContaining({ image: picture, headDirection: 'left' }),
    ),
  );
});
