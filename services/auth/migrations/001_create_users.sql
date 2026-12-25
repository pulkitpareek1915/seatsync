CREATE EXTENSION IF NOT EXISTS pgcrypto; -- for gen_random_uuid() on older Postgres

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'organizer', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- emails are stored lowercase; the unique index is the real duplicate guard
CREATE UNIQUE INDEX users_email_unique ON users (email);