'use strict';

const { z } = require('@seatsync/common');

const email = z.string().trim().toLowerCase().email().max(254);

// bcrypt only uses the first 72 bytes, so anything longer would be silently cut
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((p) => Buffer.byteLength(p, 'utf8') <= 72, 'Password must be at most 72 bytes');

const registerSchema = z.object({
  email,
  password,
  name: z.string().trim().min(1).max(100),
  // anyone can sign up as a user or organizer; admin is only given by another admin
  role: z.enum(['user', 'organizer']).default('user'),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

const changeRoleSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ role: z.enum(['user', 'organizer', 'admin']) }),
};

module.exports = { registerSchema, loginSchema, changeRoleSchema };