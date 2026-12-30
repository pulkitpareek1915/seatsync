'use strict';

const { NotFoundError } = require('@seatsync/common');

function createVenueService({ models }) {
  const { Venue } = models;

  async function create(data, user) {
    const venue = await Venue.create({ ...data, createdBy: user.id });
    return venue.toJSON();
  }

  async function getById(id) {
    const venue = await Venue.findById(id);
    if (!venue) throw new NotFoundError('Venue not found');
    return venue.toJSON();
  }

  return { create, getById };
}

module.exports = { createVenueService };