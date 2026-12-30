'use strict';

const { NotFoundError, ForbiddenError } = require('@seatsync/common');

function createEventService({ models, cache }) {
  const { Event } = models;

  // organizers manage only their own events; admins manage all
  function canManage(event, user) {
    return Boolean(user) && (user.role === 'admin' || event.organizerId === user.id);
  }

  async function findManageable(id, user) {
    const event = await Event.findById(id);
    if (!event) throw new NotFoundError('Event not found');
    if (!canManage(event, user)) throw new ForbiddenError('You can only manage your own events');
    return event;
  }

  // new events start as drafts: invisible to the public, so no cache to clear
  async function create(data, user) {
    const event = await Event.create({ ...data, organizerId: user.id });
    return event.toJSON();
  }

  async function update(id, data, user) {
    const event = await findManageable(id, user);
    event.set(data);
    await event.save();
    await cache.invalidate();
    return event.toJSON();
  }

  async function publish(id, user) {
    const event = await findManageable(id, user);
    event.status = 'published';
    await event.save();
    await cache.invalidate();
    return event.toJSON();
  }

  // Cursor pagination: "give me 20 older than this id". Unlike ?page=500 it
  // doesn't make Mongo skip 10,000 documents, and new events don't shift pages.
  async function list({ city, category, q, limit, cursor }) {
    return cache.getOrLoad('list', { city, category, q, limit, cursor }, async () => {
      const filter = { status: 'published' };
      if (city) filter.cities = city;
      if (category) filter.category = category;
      if (q) filter.$text = { $search: q };
      if (cursor) filter._id = { $lt: cursor };

      // one extra row tells us whether there is a next page
      const rows = await Event.find(filter)
        .sort({ _id: -1 })
        .limit(limit + 1)
        .select('-__v')
        .lean();
      const items = rows.slice(0, limit);
      const nextCursor = rows.length > limit ? String(items[items.length - 1]._id) : null;
      return { items, nextCursor };
    });
  }

  // Published events are public and cached. A draft is only visible to the
  // organizer who owns it (or an admin), and never cached.
  async function getById(id, user) {
    const { value, cache: status } = await cache.getOrLoad('detail', { id }, () =>
      Event.findOne({ _id: id, status: 'published' }).select('-__v').lean()
    );
    if (value) return { event: value, cache: status };

    const draft = await Event.findById(id).select('-__v').lean();
    if (draft && canManage(draft, user)) return { event: draft, cache: 'BYPASS' };
    throw new NotFoundError('Event not found');
  }

  return { create, update, publish, list, getById, findManageable };
}

module.exports = { createEventService };