'use strict';

const { z } = require('@seatsync/common');
const { CATEGORIES } = require('../models/event.model');

const objectId = z.string().regex(/^[a-f0-9]{24}$/, 'Invalid id');
const idParams = z.object({ id: objectId });

const sectionSchema = z.object({
  name: z.string().trim().min(1).max(20),
  rows: z.array(z.string().trim().min(1).max(3)).min(1).max(50),
  seatsPerRow: z.number().int().min(1).max(100),
});

const createVenueSchema = z.object({
  name: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(60),
  address: z.string().trim().max(200).optional(),
  sections: z.array(sectionSchema).min(1).max(10),
});

const createEventSchema = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(CATEGORIES),
  language: z.string().trim().max(30).optional(),
  durationMins: z.number().int().min(1).max(1000).optional(),
});

// PATCH: same fields, all optional, but at least one
const updateEventSchema = createEventSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to update');

const listEventsQuery = z.object({
  city: z.string().trim().toLowerCase().optional(),
  category: z.enum(CATEGORIES).optional(),
  q: z.string().trim().min(2).max(50).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: objectId.optional(),
});

const createShowSchema = z.object({
  venueId: objectId,
  startsAt: z.coerce.date().refine((d) => d > new Date(), 'Show must start in the future'),
  prices: z.record(z.string(), z.number().int().min(0).max(100000)),
});

module.exports = {
  idParams,
  createVenueSchema,
  createEventSchema,
  updateEventSchema,
  listEventsQuery,
  createShowSchema,
};