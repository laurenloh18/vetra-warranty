-- Registration is stored as pending until email verification activates warranty

alter table paddles drop constraint if exists paddles_status_check;

alter table paddles
  add constraint paddles_status_check
  check (status in ('unregistered', 'pending', 'registered', 'flagged', 'revoked'));
