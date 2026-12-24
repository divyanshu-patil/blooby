import { Router } from 'express';
import { optionalAuth } from '../middlewares/authenticate.js';
import { validate } from '../middlewares/validateDto.js';
import { viewLimiter } from '../middlewares/rateLimiter.js';
import { pageViewsService } from '../services/pageViews.service.js';
import { env } from '../config/env.js';
import { pageViewDto, type PageViewDto } from '../dtos/events/index.js';

/**
 * Where the browser says "someone opened this page".
 *
 * Open to signed-out callers on purpose: a traffic counter that only counts signed-in
 * people is not a traffic counter. `optionalAuth` attaches the person when there is one,
 * so the panel can separate "visits" from "visits by our users".
 *
 * It answers 204 and writes nothing synchronously — the view is buffered and flushed in a
 * batch (see services/pageViews.service.ts). Nothing the visitor is waiting for touches
 * the database.
 */
export const eventsRoutes = Router();

const selfHost = (() => { try { return new URL(env.appUrl).hostname.replace(/^www\./, ''); } catch { return ''; } })();

eventsRoutes.post('/view', viewLimiter, optionalAuth, validate(pageViewDto), (req, res) => {
  pageViewsService.record(req, req.body as PageViewDto, selfHost);
  res.status(204).end();
});
