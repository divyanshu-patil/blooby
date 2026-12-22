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

const write = async () => {
  await userEvent.type(await screen.findByTitle('Subject line'), 'News');
  await userEvent.type(screen.getByTitle(/plain text; a blank line/i), 'Body');
};

it('goes to Google to link, and drops the old outcome from the address first', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  mail.mockResolvedValue({ ...linked, account: null, recipients: null });
  connectGmail.mockResolvedValue({ url: 'https://accounts.google.com/x' });
  at('/emails?gmail=error&reason=unheard_of');
  expect(await screen.findByText('Linking Gmail did not work.')).toBeInTheDocument();
  await userEvent.click(await screen.findByRole('button', { name: /link gmail/i }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/x'));
  expect(screen.queryByText('Linking Gmail did not work.')).not.toBeInTheDocument();
  vi.unstubAllGlobals();
});

it('unlinks, and names a refusal that is not an Error', async () => {
  mail.mockResolvedValue({ ...linked, recipients: 1 });
  disconnectGmail.mockResolvedValueOnce(undefined).mockRejectedValueOnce('x');
  at('/emails?gmail=connected');
  expect(await screen.findByText('Gmail linked.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Send to 1 person' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /unlink gmail/i }));
  await waitFor(() => expect(mail).toHaveBeenCalledTimes(2));
  await userEvent.click(await screen.findByRole('button', { name: /unlink gmail/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('That did not work.');
});

it('sends a test only to you, and says when it did not arrive', async () => {
  sendMail
    .mockResolvedValueOnce({ sent: 1, failed: [], halted: null, next: null })
    .mockResolvedValueOnce({ sent: 0, failed: [{ email: 'ann@gmail.com', error: 'Mailbox full' }], halted: null, next: null })
    .mockResolvedValueOnce({ sent: 0, failed: [], halted: 'Quota', next: null });
  at();
  await write();
  const go = () => userEvent.click(screen.getByRole('button', { name: /send me a test/i }));
  await go();
  expect(await screen.findByRole('status')).toHaveTextContent('Test sent to ann@gmail.com.');
  expect(sendMail).toHaveBeenCalledWith({ subject: 'News', body: 'Body', test: true });
  await go();
  expect(await screen.findByRole('alert')).toHaveTextContent('Mailbox full');
  await go();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Quota'));
});

it('can be called off at the last question, and lists who it could not reach', async () => {
  mail.mockResolvedValue({ ...linked, recipients: 1 });
  sendMail.mockResolvedValueOnce({ sent: 1, failed: [{ email: 'bo@x.io', error: 'No such user' }], halted: null, next: null });
  at();
  await write();
  const open = () => userEvent.click(screen.getByRole('button', { name: /send to 1 person/i }));
  await open();
  await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
  await open();
  await userEvent.keyboard('{Escape}');
  expect(sendMail).not.toHaveBeenCalled();
  await open();
  await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
  expect(await screen.findByRole('status')).toHaveTextContent('Sent to 1 person, 1 failed.');
  expect(screen.getByText('bo@x.io — No such user')).toBeInTheDocument();
});

it('offers a retry when the page will not load, and explains a link that came back with no reason', async () => {
  mail.mockRejectedValueOnce(new Error('offline'));
  at('/emails?gmail=error');
  expect(await screen.findByText('offline')).toBeInTheDocument();
  expect(screen.getByText('Linking Gmail did not work.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /try again|retry/i }));
  expect(await screen.findByTitle('Subject line')).toBeInTheDocument();
});

it('starts the brief from a release', async () => {
  at();
  const pick = await screen.findByTitle(/fill the brief/i) as HTMLSelectElement;
  await userEvent.selectOptions(pick, pick.options[1]!.value);
  expect((screen.getByTitle('What the email should say') as HTMLTextAreaElement).value).toMatch(/^What's new on blooby — /);
});
