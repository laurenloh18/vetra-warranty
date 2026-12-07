-- Project Nebula paddle catalogue: product, colour, and core per factory ID.
alter table paddles
  add column if not exists product text,
  add column if not exists colour text,
  add column if not exists core text;

create index if not exists paddles_colour_idx on paddles (colour);
