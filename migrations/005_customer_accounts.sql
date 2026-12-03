-- Vetra customer accounts (email + password) for warranty registration

create table if not exists customer_users (
  id serial primary key,
  email text not null unique,
  password_hash text not null,
  name text not null,
  created_at timestamptz not null default now()
);

create index if not exists customer_users_email_idx on customer_users (email);

alter table registrations
  add column if not exists customer_user_id integer references customer_users(id);

create index if not exists registrations_customer_user_idx
  on registrations (customer_user_id);
