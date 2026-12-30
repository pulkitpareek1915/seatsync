'use strict';

const { Schema } = require('mongoose');

const CATEGORIES = ['movie', 'concert', 'comedy', 'sports', 'theatre', 'other'];

const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    category: { type: String, enum: CATEGORIES, required: true },
    language: { type: String, trim: true, lowercase: true },
    durationMins: { type: Number, min: 1 },
    organizerId: { type: String, required: true, index: true },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    // copied from the venues of its shows, so "events in pune" is one query
    // instead of events -> shows -> venues (denormalization)
    cities: { type: [String], default: [] },
  },
  { timestamps: true }
);

// ESR rule: Equality fields first, then the Sort field. Each index serves one
// listing query without an in-memory sort:
//   published events in a city, newest first
eventSchema.index({ status: 1, cities: 1, _id: -1 });
//   published events of a category, newest first
eventSchema.index({ status: 1, category: 1, _id: -1 });
// enables ?q=search on title and description
eventSchema.index({ title: 'text', description: 'text' });
eventSchema.set('toJSON', { versionKey: false });

module.exports = { eventSchema, CATEGORIES };