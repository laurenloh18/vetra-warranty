-- Customer account email verification (password accounts still require a code)

alter table customer_users
  add column if not exists email_verified_at timestamptz;

create table if not exists customer_email_codes (
  id serial primary key,
  customer_user_id integer not null references customer_users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists customer_email_codes_lookup_idx
  on customer_email_codes (customer_user_id, code_hash);
