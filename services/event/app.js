'use strict';

const { registerModels } = require('./models');
const { createCache } = require('./cache/cache');
const { createVenueService } = require('./services/venue.service');
const { createEventService } = require('./services/event.service');
const { createShowService } = require('./services/show.service');
const { createCatalogController } = require('./controllers/catalog.controller');
const registerRoutes = require('./routes');

async function buildEvent({ conn, redis, config, logger }) {
  const models = registerModels(conn);
  // build the indexes (incl. the unique venue+time one) before taking traffic
  await Promise.all(Object.values(models).map((m) => m.init()));

  const cache = createCache({ redis, ttlSec: config.CACHE_TTL_SEC, logger });
  const venues = createVenueService({ models });
  const events = createEventService({ models, cache });
  const shows = createShowService({ models, cache, events });
  const controller = createCatalogController({ venues, events, shows });

  return { routes: (app) => registerRoutes(app, { controller, config }) };
}

module.exports = { buildEvent };