import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import { createContainer } from './container.js';
import type { Mailer } from './modules/notifications/mailer.js';
import type { Database } from './db/database.js';
import { errorHandler, notFound } from './http/error-handler.js';
import { website, websiteFolder } from './http/website.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { reviewRoutes } from './modules/reviews/review.routes.js';
import { contactRoutes } from './modules/contact/contact.routes.js';
import { contentRoutes } from './modules/content/content.routes.js';
import { eventRoutes } from './modules/events/event.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { mediaRoutes } from './modules/media/media.routes.js';
import { visitRoutes } from './modules/visits/visit.routes.js';
import { statsRoutes } from './modules/stats/stats.routes.js';
import { settingsRoutes } from './modules/payments/settings.routes.js';

/**
 * Builds the API. Everything it needs is passed in, so tests can use an
 * in-memory database and their own settings.
 *
 *   /api/health          status check
 *   /api/v1/contact      Contact page form, and the staff list of messages
 *   /api/v1/visits       Plan Your Visit form, and the staff list of requests
 *   /api/v1/content      website text edited by staff
 *   /api/v1/events       events, and reserving a place at one
 *   /api/v1/media        photos staff added: the gallery and the pages' opening photos
 *   /api/v1/stats        visitor statistics (no cookies), and their summary for staff
 *   /api/v1/settings     where guests pay a deposit (staff see it, owners change it)
 *   /api/v1/admin        staff dashboard: session check and counts
 *   everything else      the website itself, when its built files are there (see websiteFolder)
 */
export function createApp(env: Env, db: Database, options: { mailer?: Mailer } = {}) {
  const { services, repositories, guards } = createContainer(env, db, options);
  const app = express();
  /** Creates or updates the staff account from the settings; call once before listening */
  const prepare = () => services.staff.ensureAccount(env);

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // real visitor address behind the hosting proxy; behind Cloudflare see visitorAddress (http/rate-limit.ts)
  app.use(
    helmet({
      // the website loads its fonts from Google and embeds the Google map and the YouTube film
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'frame-src': ["'self'", 'https://www.google.com', 'https://www.youtube-nocookie.com'],
          'connect-src': ["'self'"],
        },
      },
      // the logo is shown inside the emails, which are read on other sites
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // embedded services (the map, the film) are told which site they are on, never which page:
      // the same as a browser's own default
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use(cors({ origin: env.CORS_ORIGINS, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }));
  // text (the website's scripts and styles, the API's answers) travels compressed: about a third of
  // the size, which matters most on phones. Photographs are already compressed and are left alone.
  app.use(compression());
  app.use(express.json({ limit: '32kb' }));

  const v1 = express.Router();
  v1.use('/contact', contactRoutes(services.contact, guards));
  v1.use('/visits', visitRoutes(services.visits, guards));
  v1.use('/content', contentRoutes(services.content, guards));
  v1.use('/events', eventRoutes(services.events, services.bookings, guards));
  v1.use('/media', mediaRoutes(services.media, guards));
  v1.use('/reviews', reviewRoutes(repositories.reviews, guards));
  v1.use('/stats', statsRoutes(repositories.stats, guards));
  v1.use('/settings', settingsRoutes(repositories.settings, guards));
  v1.use('/admin', adminRoutes(repositories, services.staff, guards));

  app.use('/api/health', healthRoutes(db));
  app.use('/api/v1', v1);
  app.use('/api', notFound);
  const webDist = websiteFolder(env);
  if (webDist) app.use(website(webDist));
  app.use(errorHandler);

  return Object.assign(app, { prepare });
}
