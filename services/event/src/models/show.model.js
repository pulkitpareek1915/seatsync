'use strict';

const { Schema } = require('mongoose');

// One screening/performance of an event at a venue at a time.
const showSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    venueId: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    city: { type: String, required: true }, // copied from the venue
    startsAt: { type: Date, required: true },
    // price per section, e.g. { GOLD: 300, SILVER: 200 }
    prices: { type: Map, of: Number, required: true },
    organizerId: { type: String, required: true },
  },
  { timestamps: true }
);

showSchema.index({ eventId: 1, startsAt: 1 });
// a venue can't host two shows starting at the same moment; the unique index
// enforces it even if two requests race (same idea as the email index in auth)
showSchema.index({ venueId: 1, startsAt: 1 }, { unique: true });
showSchema.set('toJSON', { versionKey: false, flattenMaps: true });

module.exports = showSchema;
