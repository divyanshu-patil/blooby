import { Router } from 'express';
import { reportsController } from '../controllers/reports.controller.js';
import { createReportDto } from '../dtos/reports/index.js';
import { reportLimiter } from '../middlewares/rateLimiter.js';
import { validate } from '../middlewares/validateDto.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Where an AI agent says what it could not do. No account: most people who use Blooby from a
 * command line never make one, and theirs are the problems nobody hears about. It only inserts
 * a row, so its limit is its own and tight.
 */
export const reportsRoutes = Router();

reportsRoutes.post('/', reportLimiter, validate(createReportDto), asyncHandler(reportsController.create));
