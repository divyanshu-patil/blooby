import { z } from 'zod';
import { paginationDto } from '../common.js';

/** What an agent ran into. The lengths are what make it worth reading, and what a stranger may store here. */
export const createReportDto = z.object({
  /** failed: it should have worked. missing: there is no way to do it. confusing: it worked, after too much guessing. */
  kind: z.enum(['failed', 'missing', 'confusing']).default('failed'),
  title: z.string().trim().min(8).max(140),
  goal: z.string().trim().min(10).max(2000),
  description: z.string().trim().min(20).max(6000),
  source: z.enum(['cli', 'mcp']).default('cli'),
  agent: z.string().trim().max(60).optional(),
  version: z.string().trim().max(40).optional(),
  system: z.string().trim().max(60).optional(),
});
export type CreateReportDto = z.infer<typeof createReportDto>;

const status = z.enum(['open', 'done']);
export const listReportsDto = paginationDto.extend({ status: status.default('open') });
export type ListReportsDto = z.infer<typeof listReportsDto>;
export const updateReportDto = z.object({ status });
