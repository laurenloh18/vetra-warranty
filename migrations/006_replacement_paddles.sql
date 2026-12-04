-- Replacement paddles inherit coverage from the original paddle they replace.
alter table paddles
  add column if not exists replaces_paddle_id text references paddles(id);

create index if not exists paddles_replaces_idx
  on paddles (replaces_paddle_id);
