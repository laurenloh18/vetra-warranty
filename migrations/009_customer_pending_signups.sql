-- Hold signup credentials until the email code proves ownership.
-- Prevents attackers from parking someone else's email behind their password.

create table if not exists customer_pending_signups (
  id serial primary key,
  email text not null unique,
  password_hash text not null,
  name text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists customer_pending_signups_email_idx
  on customer_pending_signups (email);
