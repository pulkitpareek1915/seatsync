'use strict';

// HTTP in, HTTP out. All rules live in the services.
function createCatalogController({ venues, events, shows }) {
  return {
    async createVenue(req, res) {
      res.status(201).json({ venue: await venues.create(req.body, req.user) });
    },

    async getVenue(req, res) {
      res.json({ venue: await venues.getById(req.params.id) });
    },

    async createEvent(req, res) {
      res.status(201).json({ event: await events.create(req.body, req.user) });
    },

    async updateEvent(req, res) {
      res.json({ event: await events.update(req.params.id, req.body, req.user) });
    },

    async publishEvent(req, res) {
      res.json({ event: await events.publish(req.params.id, req.user) });
    },

    async listEvents(req, res) {
      const { value, cache } = await events.list(req.validatedQuery);
      // X-Cache lets you see the cache working from curl
      res.set('X-Cache', cache).json(value);
    },

    async getEvent(req, res) {
      const { event, cache } = await events.getById(req.params.id, req.user);
      res.set('X-Cache', cache).json({ event });
    },

    async createShow(req, res) {
      res.status(201).json({ show: await shows.create(req.params.id, req.body, req.user) });
    },

    async listShows(req, res) {
      res.json({ shows: await shows.listForEvent(req.params.id, req.user) });
    },

    async seatMap(req, res) {
      res.json(await shows.seatMap(req.params.id));
    },
  };
}

module.exports = { createCatalogController };