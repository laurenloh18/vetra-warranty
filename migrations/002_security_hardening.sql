-- Ownership verification + claim storage guards

alter table registrations
  add column if not exists email_verified_at timestamptz;

create table if not exists ownership_codes (
  id serial primary key,
  paddle_id text not null references paddles(id),
  purpose text not null check (purpose in ('claim', 'email_verify')),
  code_hash text not null,
  email text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ownership_codes_lookup_idx
  on ownership_codes (paddle_id, purpose, email);
