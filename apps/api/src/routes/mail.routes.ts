import { Router } from 'express';
import { mailController } from '../controllers/mail.controller.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * The two mail endpoints that have to be public: Google's OAuth redirect (its signed state
 * names the admin) and the unsubscribe link in every email (its signed token names the
 * person). Everything else about mail is under /admin, behind requireAdmin.
 */
export const mailRoutes = Router();

mailRoutes.get('/google/callback', asyncHandler(mailController.callback));
mailRoutes.get('/unsubscribe', asyncHandler(mailController.unsubscribePage));
mailRoutes.post('/unsubscribe', asyncHandler(mailController.unsubscribe));
