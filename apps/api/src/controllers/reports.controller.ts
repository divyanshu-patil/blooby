import type { Request, Response } from 'express';
import type { CreateReportDto, ListReportsDto } from '../dtos/reports/index.js';
import { reportsService } from '../services/reports.service.js';

export const reportsController = {
  create: (req: Request, res: Response) => reportsService.create(req.body as CreateReportDto).then((r) => res.status(201).json(r)),
  list: (req: Request, res: Response) => reportsService.list(req.query as unknown as ListReportsDto).then((r) => res.json(r)),
  setStatus: (req: Request, res: Response) => reportsService.setStatus(req.params.id!, req.body.status).then((r) => res.json(r)),
};
