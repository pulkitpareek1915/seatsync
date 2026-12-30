'use strict';

const { Router } = require('express');
const { asyncHandler: h, validate, requireAuth, requireRole } = require('@seatsync/common');
const s = require('../validators/event.schemas');

module.exports = function registerRoutes(app, { controller: c, config }) {
  const router = Router();
  const auth = requireAuth({ secret: config.JWT_ACCESS_SECRET });
  // public route, but if a token is sent we want to know who it is (drafts)
  const maybeAuth = requireAuth({ secret: config.JWT_ACCESS_SECRET, optional: true });
  const organizer = requireRole('organizer', 'admin');
  const withId = validate({ params: s.idParams });

  // venues
  router.post(
    '/venues',
    auth,
    organizer,
    validate({ body: s.createVenueSchema }),
    h(c.createVenue)
  );
  router.get('/venues/:id', withId, h(c.getVenue));

  // events
  router.get('/events', validate({ query: s.listEventsQuery }), h(c.listEvents));
  router.post(
    '/events',
    auth,
    organizer,
    validate({ body: s.createEventSchema }),
    h(c.createEvent)
  );
  router.get('/events/:id', maybeAuth, withId, h(c.getEvent));
  router.patch(
    '/events/:id',
    auth,
    organizer,
    validate({ params: s.idParams, body: s.updateEventSchema }),
    h(c.updateEvent)
  );
  router.post('/events/:id/publish', auth, organizer, withId, h(c.publishEvent));

  // shows
  router.get('/events/:id/shows', maybeAuth, withId, h(c.listShows));
  router.post(
    '/events/:id/shows',
    auth,
    organizer,
    validate({ params: s.idParams, body: s.createShowSchema }),
    h(c.createShow)
  );
  router.get('/shows/:id/seats', withId, h(c.seatMap));

  app.use(router);
};