import { Router } from 'express';
import { optionalAuth } from '../middlewares/authenticate.js';
import { validate } from '../middlewares/validateDto.js';
import { assetsController } from '../controllers/assets.controller.js';
import { publicLimiter } from '../middlewares/rateLimiter.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ttlCache } from '../utils/ttlCache.js';
import { uuidParam } from '../dtos/common.js';
import { listAssetsDto } from '../dtos/assets/index.js';
import { listPublicProjectsDto } from '../dtos/projects/index.js';
import { projectsController } from '../controllers/projects.controller.js';
import { analyticsService } from '../services/analytics.service.js';

/**
 * The community surface is the same asset browse with `source` pinned — one service, one
 * query, one set of cards. Kept as its own path because that is the URL shape the client
 * and the spec use, not because it is a different system.
 */
export const communityRoutes = Router();
communityRoutes.use(publicLimiter);

/** the same for everybody, and made by counting every project: worked out once in five minutes */
const insights = ttlCache(5 * 60_000, () => analyticsService.insights(10, true));

const pin = (source: 'community' | 'official') => (req: import('express').Request, _res: import('express').Response, next: import('express').NextFunction) => {
  Object.defineProperty(req, 'query', { value: { ...req.query, source }, writable: true, configurable: true });
  next();
};

communityRoutes.get('/', optionalAuth, pin('community'), validate(listAssetsDto, 'query'), asyncHandler(assetsController.browse));
communityRoutes.get('/presets', optionalAuth, pin('community'), validate(listAssetsDto.extend({}), 'query'), asyncHandler(assetsController.browse));
communityRoutes.get('/expressions', optionalAuth, pin('community'), validate(listAssetsDto, 'query'), asyncHandler(assetsController.browse));
communityRoutes.get('/official', optionalAuth, pin('official'), validate(listAssetsDto, 'query'), asyncHandler(assetsController.browse));
// public projects (trending or newest) and the public insights — before '/:id', which would take them
communityRoutes.get('/projects', validate(listPublicProjectsDto, 'query'), asyncHandler(projectsController.listPublic));
communityRoutes.get('/insights', asyncHandler((_req, res) => insights('').then((r) => res.json(r))));
communityRoutes.get('/:id', optionalAuth, validate(uuidParam('id'), 'params'), asyncHandler(assetsController.get));
