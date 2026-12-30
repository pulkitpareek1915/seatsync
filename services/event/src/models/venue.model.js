'use strict';

const { Schema } = require('mongoose');

// A seat layout is stored as a short description (sections, rows, seats per
// row), not as one document per seat. 500 seats = one small document.
const sectionSchema = new Schema(
  {
    name: { type: String, required: true, uppercase: true, trim: true }, // GOLD, SILVER
    rows: { type: [String], required: true }, // ['A', 'B', 'C']
    seatsPerRow: { type: Number, required: true, min: 1, max: 100 },
  },
  { _id: false }
);

const venueSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true, lowercase: true, trim: true, index: true },
    address: { type: String, trim: true },
    sections: { type: [sectionSchema], required: true },
    createdBy: { type: String, required: true }, // user id from auth (a UUID, not an ObjectId)
  },
  // id: false stops mongoose adding a second "id" next to "_id" in JSON
  { timestamps: true, id: false }
);

venueSchema.virtual('capacity').get(function capacity() {
  return this.sections.reduce((sum, s) => sum + s.rows.length * s.seatsPerRow, 0);
});
venueSchema.set('toJSON', { virtuals: true, versionKey: false });

module.exports = venueSchema;