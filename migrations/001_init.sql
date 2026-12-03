-- Vetra Warranty NFC v1 schema

create table if not exists staff_users (
  id serial primary key,
  email text not null unique,
  password_hash text not null,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists retailers (
  id serial primary key,
  name text not null,
  country text not null,
  city text,
  authorized boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  unique (name, country)
);

create table if not exists paddle_batches (
  id text primary key,
  label text not null,
  size integer not null,
  created_at timestamptz not null default now()
);

create table if not exists paddles (
  id text primary key,
  batch_id text not null references paddle_batches(id),
  status text not null default 'unregistered'
    check (status in ('unregistered', 'pending', 'registered', 'flagged', 'revoked')),
  created_at timestamptz not null default now()
);

create index if not exists paddles_status_idx on paddles (status);
create index if not exists paddles_batch_idx on paddles (batch_id);

create table if not exists registrations (
  id serial primary key,
  paddle_id text not null unique references paddles(id),
  country text not null,
  retailer_id integer not null references retailers(id),
  purchase_date date not null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text,
  receipt_filename text,
  receipt_mime text,
  receipt_data bytea,
  warranty_starts_at date not null,
  warranty_ends_at date not null,
  auto_activated_at timestamptz not null default now(),
  flags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists registrations_email_idx on registrations (customer_email);

create table if not exists registration_attempts (
  id serial primary key,
  paddle_id text not null,
  country text,
  retailer_name text,
  purchase_date date,
  customer_email text,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists claims (
  id serial primary key,
  paddle_id text not null references paddles(id),
  customer_name text not null,
  customer_email text not null,
  description text not null,
  photo_filename text,
  photo_mime text,
  photo_data bytea,
  status text not null default 'open'
    check (status in ('open', 'in_review', 'approved', 'denied', 'closed')),
  staff_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists claims_status_idx on claims (status);
create index if not exists claims_paddle_idx on claims (paddle_id);

create table if not exists paddle_events (
  id serial primary key,
  paddle_id text not null references paddles(id),
  event_type text not null,
  detail text,
  staff_email text,
  created_at timestamptz not null default now()
);
