import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';

const mail = vi.fn();
const connectGmail = vi.fn();
const disconnectGmail = vi.fn();
const draftMail = vi.fn();
const sendMail = vi.fn();
vi.mock('@blooby/studio', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@blooby/studio');
  return { ...actual, adminApi: { mail, connectGmail, disconnectGmail, draftMail, sendMail } };
});

const { Mail } = await import('./Mail');
const at = (path = '/emails') => render(<MemoryRouter initialEntries={[path]}><Mail /></MemoryRouter>);
const linked = { configured: true, account: { email: 'ann@gmail.com' }, fromName: 'Ann via Blooby', recipients: 3 };

beforeEach(() => {
  for (const fn of [mail, connectGmail, disconnectGmail, draftMail, sendMail]) fn.mockReset();
  mail.mockResolvedValue(linked);
});

it('says what is missing when the server has no Google client', async () => {
  mail.mockResolvedValue({ configured: false, account: null, fromName: 'Ann via Blooby', recipients: null });
  at();
  expect(await screen.findByText(/GOOGLE_CLIENT_ID/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /link gmail/i })).not.toBeInTheDocument();
});

it('offers to link Gmail, naming how mail will be signed', async () => {
  mail.mockResolvedValue({ ...linked, account: null, recipients: null });
  at();
  expect(await screen.findByRole('button', { name: /link gmail/i })).toBeInTheDocument();
  expect(screen.getByText('Ann via Blooby')).toBeInTheDocument();
});

it('drafts from a brief into editable fields', async () => {
  draftMail.mockResolvedValue({ subject: 'Curved text is here', body: 'Hi —\n\nYou can now bend words.' });
  at();
  await userEvent.type(await screen.findByPlaceholderText(/new home page/i), 'curved text presets');
  await userEvent.click(screen.getByRole('button', { name: /^draft$/i }));
  expect(draftMail).toHaveBeenCalledWith('curved text presets');
  expect(await screen.findByDisplayValue('Curved text is here')).toBeInTheDocument();
});

it('asks before sending, then sends every page and reports the total', async () => {
  draftMail.mockResolvedValue({ subject: 'News', body: 'Body' });
  sendMail
    .mockResolvedValueOnce({ sent: 2, failed: [], halted: null, next: 2 })
    .mockResolvedValueOnce({ sent: 1, failed: [], halted: null, next: null });
  at();
  await userEvent.type(await screen.findByPlaceholderText(/new home page/i), 'news');
  await userEvent.click(screen.getByRole('button', { name: /^draft$/i }));
  await userEvent.click(await screen.findByRole('button', { name: /send to 3 people/i }));
  expect(sendMail).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Sent to 3 people.'));
  expect(sendMail.mock.calls.map(([b]) => b.page)).toEqual([1, 2]);
});

it('stops and says how far it got when Gmail halts', async () => {
  draftMail.mockResolvedValue({ subject: 'News', body: 'Body' });
  sendMail.mockResolvedValueOnce({ sent: 1, failed: [], halted: 'Daily sending quota exceeded', next: null });
  at();
  await userEvent.type(await screen.findByPlaceholderText(/new home page/i), 'news');
  await userEvent.click(screen.getByRole('button', { name: /^draft$/i }));
  await userEvent.click(await screen.findByRole('button', { name: /send to 3 people/i }));
  await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Stopped after 1 sent: Daily sending quota exceeded');
});

it('explains a failed Gmail link coming back from Google', async () => {
  at('/emails?gmail=error&reason=access_denied');
  expect(await screen.findByText('Google sign-in was cancelled.')).toBeInTheDocument();
});
