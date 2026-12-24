import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedbackPage } from '../pages/FeedbackPage/FeedbackPage';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter>
      <FeedbackPage />
    </MemoryRouter>,
  );
});
afterEach(() => vi.unstubAllGlobals());

const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('feedback page', () => {
  it('sends a single tapped answer', async () => {
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    tap('With help');
    tap('Send');
    expect(await screen.findByRole('heading', { name: 'Thank you' })).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({
      message: '',
      reachedTv: 'helped',
    });
  });

  it('keeps the words when sending fails', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
    const field = screen.getByLabelText('What worked, and where did you get stuck?');
    fireEvent.change(field, { target: { value: 'The TV code was hard to find' } });
    tap('Send');
    expect(await screen.findByRole('alert')).toHaveTextContent("didn't send");
    expect(field).toHaveValue('The TV code was hard to find');
  });
});
