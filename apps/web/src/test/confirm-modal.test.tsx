import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmModal } from '../components/ui/ConfirmModal';

function open(props: Partial<Parameters<typeof ConfirmModal>[0]> = {}) {
  const onConfirm = vi.fn(async () => {});
  const onClose = vi.fn();

  render(
    <ConfirmModal
      title="Delete this aquarium?"
      message="It will be gone for good."
      confirmLabel="Delete aquarium"
      onConfirm={onConfirm}
      onClose={onClose}
      {...props}
    />,
  );

  return { onConfirm, onClose };
}

const action = () => screen.getByRole('button', { name: 'Delete aquarium' });

describe('ConfirmModal', () => {
  it('does nothing until the person confirms', async () => {
    const { onConfirm, onClose } = open();
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(action());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('unlocks the action only after the exact name is typed', () => {
    open({ requiredText: 'Reef' });
    expect(action()).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Ree' } });
    expect(action()).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Reef' } });
    expect(action()).toBeEnabled();
  });

  it('stays open and shows the reason when the action fails', async () => {
    const { onClose } = open({
      onConfirm: async () => {
        throw new Error('Disconnect the TV first.');
      },
    });

    fireEvent.click(action());
    expect(await screen.findByRole('alert')).toHaveTextContent('Disconnect the TV first.');
    expect(onClose).not.toHaveBeenCalled();
    expect(action()).toBeEnabled();
  });

  it('keeps Escape from also closing the panel underneath', () => {
    const panel = vi.fn();
    document.addEventListener('keydown', panel);
    const { onClose } = open();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Cancel' }), { key: 'Escape' });
    document.removeEventListener('keydown', panel);

    expect(onClose).toHaveBeenCalledOnce();
    expect(panel).not.toHaveBeenCalled();
  });
});
