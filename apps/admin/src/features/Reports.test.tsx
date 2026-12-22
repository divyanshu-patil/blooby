import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const reports = vi.fn(), setReportStatus = vi.fn();
vi.mock('@blooby/studio', async () => ({ ...(await vi.importActual<Record<string, unknown>>('@blooby/studio')), adminApi: { reports, setReportStatus } }));
const { Reports } = await import('./Reports');

const row = (over: Record<string, unknown> = {}) => ({ id: 'r1', kind: 'missing', title: 'Words cannot curve', goal: 'a round badge', description: 'they stay in a line', source: 'cli', agent: 'claude-code', version: '0.1.0', system: 'darwin', status: 'open', createdAt: '2026-12-22T00:00:00Z', ...over });
beforeEach(() => { reports.mockReset().mockResolvedValue({ items: [row()], nextCursor: null }); setReportStatus.mockReset().mockResolvedValue({}); });

it('shows what the agent wanted, what happened, and where it came from', async () => {
  reports.mockResolvedValue({ items: [row(), row({ id: 'r2', title: 'Over the wire', source: 'mcp', agent: null, version: null, system: null })], nextCursor: 'c1' });
  render(<Reports />);
  expect(await screen.findByText('Words cannot curve')).toBeInTheDocument();
  expect(screen.getAllByText('they stay in a line')).toHaveLength(2);
  expect(screen.getByText(/claude-code · on the command line · version 0.1.0 · darwin/)).toBeInTheDocument();
  expect(screen.getByText(/An agent · over MCP/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /next/i }));
  await waitFor(() => expect(reports).toHaveBeenLastCalledWith({ status: 'open', q: undefined, limit: 30, cursor: 'c1' }));
});

it('takes one off the list and puts it back, and says when it could not', async () => {
  render(<Reports />);
  await userEvent.click(await screen.findByRole('button', { name: 'Mark as done' }));
  expect(setReportStatus).toHaveBeenCalledWith('r1', 'done');
  await waitFor(() => expect(reports).toHaveBeenCalledTimes(2));
  setReportStatus.mockRejectedValueOnce(new Error('not today'));
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Open again' }));
  expect(setReportStatus).toHaveBeenLastCalledWith('r1', 'open');
  expect(await screen.findByText(/not today/)).toBeInTheDocument();
});

it('says so when there is nothing, for each list and for a search', async () => {
  reports.mockResolvedValue({ items: [], nextCursor: null });
  render(<Reports />);
  expect(await screen.findByText('Nothing reported')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(await screen.findByText('Nothing done yet')).toBeInTheDocument();
  await userEvent.type(screen.getByPlaceholderText('Search reports'), 'ears');
  expect(await screen.findByText('No match')).toBeInTheDocument();
});

it('offers another try when the list does not come', async () => {
  reports.mockRejectedValueOnce(new Error('nope'));
  render(<Reports />);
  expect(await screen.findByText(/nope/)).toBeInTheDocument();
});
