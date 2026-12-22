import type { CreateReportDto, ListReportsDto } from '../dtos/reports/index.js';
import { page } from '../repositories/projects.repository.js';
import { reportsRepository } from '../repositories/reports.repository.js';
import { HttpError } from '../utils/httpError.js';

/** What AI agents could not do with Blooby. Anyone may write one; only admins read them. */
export const reportsService = {
  create: (r: CreateReportDto) => reportsRepository.create(r),
  list: async (o: ListReportsDto) => page(await reportsRepository.list(o), o.limit),
  async setStatus(id: string, status: 'open' | 'done') {
    if (!(await reportsRepository.setStatus(id, status)).count) throw HttpError.notFound('That report does not exist.');
    return { id, status };
  },
};
