import { expect, it, vi } from 'vitest';

const repo = { create: vi.fn(async () => ({ id: 'r1' })), list: vi.fn(), setStatus: vi.fn() };
vi.mock('../repositories/reports.repository.js', () => ({ reportsRepository: repo }));
const { reportsService } = await import('./reports.service.js');
const { createReportDto, listReportsDto } = await import('../dtos/reports/index.js');

const good = { title: 'Ears do not swing', goal: 'a cat whose ears swing', description: 'I set swing= and nothing moved at all' };

it('takes a report worth reading, and nothing longer than it needs', async () => {
  expect(createReportDto.parse(good)).toMatchObject({ kind: 'failed', source: 'cli' });
  for (const bad of [{ title: 'short' }, { goal: '' }, { description: 'no' }, { description: 'x'.repeat(6001) }, { kind: 'rude' }]) expect(createReportDto.safeParse({ ...good, ...bad }).success, JSON.stringify(bad).slice(0, 40)).toBe(false);
  expect(await reportsService.create(createReportDto.parse(good))).toEqual({ id: 'r1' });
});

it('lists the open ones a page at a time, and marks one done', async () => {
  repo.list.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  expect(await reportsService.list({ ...listReportsDto.parse({}), limit: 2 })).toEqual({ items: [{ id: 'a' }, { id: 'b' }], nextCursor: 'b' });
  expect(repo.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'open', limit: 2 }));
  repo.setStatus.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  expect(await reportsService.setStatus('a', 'done')).toEqual({ id: 'a', status: 'done' });
  await expect(reportsService.setStatus('zz', 'done')).rejects.toThrow('does not exist');
});
