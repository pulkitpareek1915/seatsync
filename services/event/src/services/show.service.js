'use strict';

const { NotFoundError, ValidationError, ConflictError } = require('@seatsync/common');

const MONGO_DUPLICATE_KEY = 11000;

function createShowService({ models, cache, events }) {
  const { Show, Venue, Event } = models;

  async function create(eventId, data, user) {
    const event = await events.findManageable(eventId, user);
    const venue = await Venue.findById(data.venueId);
    if (!venue) throw new NotFoundError('Venue not found');

    const prices = normalizePrices(data.prices, venue);

    let show;
    try {
      show = await Show.create({
        eventId: event._id,
        venueId: venue._id,
        city: venue.city,
        startsAt: data.startsAt,
        prices,
        organizerId: event.organizerId,
      });
    } catch (err) {
      if (err.code === MONGO_DUPLICATE_KEY) {
        throw new ConflictError('This venue already has a show at that time');
      }
      throw err;
    }

    // keep the copied city list in sync; $addToSet skips duplicates
    await Event.updateOne({ _id: event._id }, { $addToSet: { cities: venue.city } });
    await cache.invalidate();
    return show.toJSON();
  }

  // upcoming shows; the event must be visible to this user (published, or theirs)
  async function listForEvent(eventId, user) {
    await events.getById(eventId, user);
    return Show.find({ eventId, startsAt: { $gt: new Date() } })
      .sort({ startsAt: 1 })
      .populate('venueId', 'name city address')
      .select('-__v')
      .lean();
  }

  // The seat map is built from the venue layout. A show's layout never
  // changes, so it is cached. Which seats are TAKEN is the booking service's
  // job (Batch 6), not ours.
  async function seatMap(showId) {
    const { value } = await cache.getOrLoad('seats', { showId }, async () => {
      const show = await Show.findById(showId).lean();
      if (!show) return null;
      const venue = await Venue.findById(show.venueId).lean();
      return buildSeatMap(show, venue);
    });
    if (!value) throw new NotFoundError('Show not found');
    return value;
  }

  return { create, listForEvent, seatMap };
}

// Every venue section needs a price, and no unknown sections are allowed.
function normalizePrices(prices, venue) {
  const given = Object.fromEntries(
    Object.entries(prices).map(([section, price]) => [section.trim().toUpperCase(), price])
  );
  const sections = venue.sections.map((s) => s.name);
  const details = [
    ...sections
      .filter((s) => given[s] === undefined)
      .map((s) => ({
        in: 'body',
        field: `prices.${s}`,
        message: 'Missing price for this section',
      })),
    ...Object.keys(given)
      .filter((s) => !sections.includes(s))
      .map((s) => ({ in: 'body', field: `prices.${s}`, message: 'Venue has no such section' })),
  ];
  if (details.length) throw new ValidationError(details);
  return given;
}

// Seat ids look like "GOLD-A7": section, row, number. Booking will use them.
function buildSeatMap(show, venue) {
  const sections = venue.sections.map((s) => ({
    name: s.name,
    price: show.prices[s.name],
    rows: s.rows.map((row) => ({
      row,
      seats: Array.from({ length: s.seatsPerRow }, (_, i) => `${s.name}-${row}${i + 1}`),
    })),
  }));
  const totalSeats = venue.sections.reduce((n, s) => n + s.rows.length * s.seatsPerRow, 0);
  return {
    showId: String(show._id),
    eventId: String(show.eventId),
    startsAt: show.startsAt,
    venue: { id: String(venue._id), name: venue.name, city: venue.city },
    totalSeats,
    sections,
  };
}

module.exports = { createShowService, buildSeatMap };