'use strict';

const { Router } = require('express');

module.exports = function registerRoutes(app) {
  const router = Router();
  // placeholder until the real routes land
  router.get('/', (req, res) => {
    res.json({ service: 'booking-service', status: 'scaffolded', requestId: req.id });
  });
  app.use('/', router);
};