import { Router } from 'express';
import type { Guards } from '../../http/guards.js';
import { requireOwner } from '../../http/require-admin.js';
import { sendData } from '../../http/respond.js';
import { validateBody } from '../../http/validate.js';
import { logger } from '../../lib/logger.js';
import { SavePaymentAccounts } from './payment.schema.js';
import type { SettingsRepository } from './settings.repository.js';

/**
 * GET /settings/admin/payment   staff: where guests pay a deposit (the CBE account, the telebirr number)
 * PUT /settings/admin/payment   owners only: change them; where the money goes is the owners' to decide
 */
export function settingsRoutes(settings: SettingsRepository, guards: Guards) {
  const router = Router();

  router.get('/admin/payment', ...guards.admin, async (_req, res) => {
    sendData(res, await settings.paymentAccounts());
  });

  router.put('/admin/payment', ...guards.admin, requireOwner, validateBody(SavePaymentAccounts), async (req, res) => {
    const saved = await settings.savePaymentAccounts(req.body);
    logger.info('settings: payment accounts changed', { by: res.locals.staff?.id, cbe: Boolean(saved.cbe), telebirr: Boolean(saved.telebirr) });
    sendData(res, saved);
  });

  return router;
}
