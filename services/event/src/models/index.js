'use strict';

const venueSchema = require('./venue.model');
const { eventSchema } = require('./event.model');
const showSchema = require('./show.model');

// Models are registered on our own connection (not the global mongoose one),
// so tests can open and close it cleanly.
function registerModels(conn) {
  return {
    Venue: conn.model('Venue', venueSchema),
    Event: conn.model('Event', eventSchema),
    Show: conn.model('Show', showSchema),
  };
}

module.exports = { registerModels };