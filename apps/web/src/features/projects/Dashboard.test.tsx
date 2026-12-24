import { beforeEach, expect, it, vi } from 'vitest';
import { render as mount, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';

const list = vi.fn();
const create = vi.fn();
const update = vi.fn();
const duplicate = vi.fn();
const remove = vi.fn();
const getData = vi.fn(() => Promise.resolve({ data: {} }));
vi.mock('@blooby/studio', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@blooby/studio');
  return { ...actual, projectsApi: { list, create, update, duplicate, remove, getData } };
});

const { Dashboard, Examples } = await import('./Dashboard');
const render = (ui: React.ReactElement) => mount(ui, { wrapper: MemoryRouter });

const row = (over: Record<string, unknown> = {}) => ({
  id: 'p1', name: 'My mascot', visibility: 'private', thumbnailUrl: null,
  updatedAt: '2026-08-01T00:00:00Z', createdAt: '2026-07-01T00:00:00Z', ...over,
});

beforeEach(() => {
  for (const fn of [list, create, update, duplicate, remove]) fn.mockReset();
  list.mockResolvedValue({ items: [row()], nextCursor: null });
  create.mockResolvedValue(row({ id: 'new' }));
  for (const fn of [update, duplicate]) fn.mockResolvedValue(row());
  remove.mockResolvedValue(undefined);
});

const openMenu = async () => {
  const card = (await screen.findByText('My mascot')).closest('.card') ?? document.body;
  await userEvent.click(within(card as HTMLElement).getByRole('button', { name: /⋯|more|menu/i }));
};

it('lists your projects, most recently edited first by default', async () => {
  render(<Dashboard onOpen={() => {}} />);
  expect(await screen.findByText('My mascot')).toBeInTheDocument();
  expect(list).toHaveBeenCalledWith({ q: undefined, sort: 'recent', limit: 48 });
});

it('invites a first project rather than showing an empty grid', async () => {
  list.mockResolvedValue({ items: [], nextCursor: null });
  render(<Dashboard onOpen={() => {}} />);
  expect(await screen.findByText(/No projects yet/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /create project/i })).toBeInTheDocument();
});

it('distinguishes an empty search from an empty account', async () => {
  list.mockResolvedValue({ items: [], nextCursor: null });
  render(<Dashboard onOpen={() => {}} />);
  await screen.findByText(/No projects yet/i);
  await userEvent.type(screen.getByPlaceholderText(/search/i), 'zzz');
  expect(await screen.findByText(/No matches/i)).toBeInTheDocument();
});

it('re-queries when the sort changes', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await screen.findByText('My mascot');
  await userEvent.click(screen.getByRole('button', { name: 'Name' }));
  await waitFor(() => expect(list).toHaveBeenLastCalledWith({ q: undefined, sort: 'name', limit: 48 }));
});

it('opens a project when its card is used', async () => {
  const onOpen = vi.fn();
  render(<Dashboard onOpen={onOpen} />);
  await userEvent.click(await screen.findByText('My mascot'));
  expect(onOpen).toHaveBeenCalledWith('p1');
});

it('creates a project and goes straight into it', async () => {
  const onOpen = vi.fn();
  render(<Dashboard onOpen={onOpen} />);
  await screen.findByText('My mascot');
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.click(await screen.findByRole('button', { name: /create project/i }));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ name: 'Untitled' }));
  await waitFor(() => expect(onOpen).toHaveBeenCalledWith('new'));
});

it('falls back to "Untitled" rather than creating a nameless project', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await screen.findByText('My mascot');
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.clear(screen.getByLabelText(/project name/i));
  await userEvent.click(screen.getByRole('button', { name: /create project/i }));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ name: 'Untitled' }));
});

/** Deleting removes every saved version — it must be confirmed, not one click away. */
it('asks before deleting, and does nothing if you cancel', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Delete'));
  expect(await screen.findByText(/can’t be undone/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
  expect(remove).not.toHaveBeenCalled();
});

it('deletes once confirmed, then refreshes the grid', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Delete'));
  await userEvent.click(await screen.findByRole('button', { name: /delete project/i }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith('p1'));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
});

it('duplicates and flips visibility from the card menu', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Duplicate'));
  await waitFor(() => expect(duplicate).toHaveBeenCalledWith('p1'));

  await openMenu();
  await userEvent.click(screen.getByText('Make public'));
  await waitFor(() => expect(update).toHaveBeenCalledWith('p1', { visibility: 'public' }));
});

/**
 * These run after the menu or dialog has closed, so a rejection had nowhere to appear —
 * it rejected into the void and left a card that looked deleted until the next reload.
 */
it('says so when a delete is refused, instead of failing silently', async () => {
  remove.mockRejectedValue(new Error('That project does not exist'));
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Delete'));
  await userEvent.click(await screen.findByRole('button', { name: /delete project/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/does not exist/);
});

it('renames a project', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Rename'));
  const field = await screen.findByLabelText(/project name/i);
  await userEvent.clear(field);
  await userEvent.type(field, 'Renamed');
  await userEvent.click(screen.getByRole('button', { name: /save name/i }));
  await waitFor(() => expect(update).toHaveBeenCalledWith('p1', { name: 'Renamed' }));
});

it('names a refused action even when the failure is not an Error', async () => {
  duplicate.mockRejectedValue('x');
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Duplicate'));
  expect(await screen.findByRole('alert')).toHaveTextContent('That did not work.');
});

it('shows a failed list with a retry, and starts a project from the empty state', async () => {
  list.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ items: [], nextCursor: null });
  render(<Dashboard onOpen={() => {}} />);
  expect(await screen.findByText(/offline/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /try again|retry/i }));
  await userEvent.click(await screen.findByRole('button', { name: /^create project$/i }));
  expect(await screen.findByLabelText(/project name/i)).toBeInTheDocument();
});

it('makes a public project private', async () => {
  list.mockResolvedValue({ items: [row({ visibility: 'public' })], nextCursor: null });
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Make private'));
  await waitFor(() => expect(update).toHaveBeenCalledWith('p1', { visibility: 'private' }));
});

it('dismisses the rename, delete and create dialogs', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Rename'));
  await userEvent.click(await screen.findByRole('button', { name: /cancel/i }));
  await openMenu();
  await userEvent.click(screen.getByText('Delete'));
  await screen.findByText(/can’t be undone/i);
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.click(await screen.findByRole('button', { name: /cancel/i }));
  expect(screen.queryByLabelText(/project name/i)).toBeNull();
});

it('creates with Enter, and reports a refusal in either form', async () => {
  create.mockRejectedValueOnce(new Error('Quota')).mockRejectedValueOnce('x');
  render(<Dashboard onOpen={() => {}} />);
  await screen.findByText('My mascot');
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.type(await screen.findByLabelText(/project name/i), 'x{Enter}');
  expect(await screen.findByText('Quota')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText(/project name/i), '{Enter}');
  expect(await screen.findByText('Could not create the project.')).toBeInTheDocument();
});

it('renames with Enter, and not with an empty name', async () => {
  render(<Dashboard onOpen={() => {}} />);
  await openMenu();
  await userEvent.click(screen.getByText('Rename'));
  const field = await screen.findByLabelText(/project name/i);
  await userEvent.type(field, '{Enter}');
  await waitFor(() => expect(update).toHaveBeenCalledWith('p1', { name: 'My mascot' }));
  await openMenu();
  await userEvent.click(screen.getByText('Rename'));
  const again = await screen.findByLabelText(/project name/i);
  await userEvent.clear(again);
  await userEvent.type(again, '{Enter}');
  expect(update).toHaveBeenCalledTimes(1);
});

it('starts a puppet from Buddy or on an empty stage, by picking it or by double-clicking', async () => {
  const onOpen = vi.fn();
  render(<Dashboard onOpen={onOpen} />);
  await screen.findByText('My mascot');
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.click(await screen.findByRole('radio', { name: 'Blooby Puppet' }));
  await userEvent.click(screen.getByRole('button', { name: /create project/i }));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ name: 'Untitled', project: { puppet: expect.stringMatching(/^puppet "Untitled"[^]*state /m) } }));
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.click(await screen.findByRole('radio', { name: 'Blooby Puppet' }));
  await userEvent.click(screen.getByRole('button', { name: /an empty stage/i }));
  await userEvent.click(screen.getByRole('button', { name: /create project/i }));
  await waitFor(() => expect(create).toHaveBeenLastCalledWith({ name: 'Untitled', project: { puppet: 'puppet "Untitled" 480\n' } }));
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.dblClick(await screen.findByRole('radio', { name: 'Blooby Classic' }));
  await waitFor(() => expect(create).toHaveBeenLastCalledWith({ name: 'Untitled' }));
  expect(create).toHaveBeenCalledTimes(3);
});

it('opens one example at a time, and says why it could not', async () => {
  const onOpen = vi.fn();
  create.mockRejectedValueOnce(new Error('no room')).mockRejectedValueOnce('x');
  render(<Examples onOpen={onOpen} />);
  const pip = () => screen.getByRole('button', { name: /^Pip/ });
  await userEvent.click(pip());
  expect(await screen.findByRole('alert')).toHaveTextContent('no room');
  await userEvent.click(pip());
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not open the example.'));
  await userEvent.click(pip());
  await waitFor(() => expect(onOpen).toHaveBeenCalledWith('new'));
});

it('makes one project however often Enter is pressed', async () => {
  create.mockReturnValue(new Promise(() => {}));
  render(<Dashboard onOpen={() => {}} />);
  await screen.findByText('My mascot');
  await userEvent.click(screen.getByRole('button', { name: /new project/i }));
  await userEvent.type(await screen.findByLabelText(/project name/i), '{Enter}{Enter}');
  expect(create).toHaveBeenCalledTimes(1);
});
