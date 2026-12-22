import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { reportsController } from '../controllers/reports.controller.js';
import { createReportDto } from '../dtos/reports/index.js';
import { caller, store } from '../middlewares/rateLimiter.js';
import { validate } from '../middlewares/validateDto.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Where an AI agent says what it could not do. No account: most people who use Blooby from a
 * command line never make one, and theirs are the problems nobody hears about. It only inserts
 * a row, so its limit is its own and tight.
 */
export const reportsRoutes = Router();

const limiter = rateLimit({
  windowMs: 10 * 60_000, limit: 20, keyGenerator: caller, standardHeaders: 'draft-7', legacyHeaders: false, passOnStoreError: true,
  store: store('reports'), message: { error: 'Too many reports. Try again in a few minutes.', code: 'rate_limited' },
});

reportsRoutes.post('/', limiter, validate(createReportDto), asyncHandler(reportsController.create));
