-- Store who attempted a blocked registration (name + receipt) for staff review.
alter table registration_attempts
  add column if not exists customer_name text,
  add column if not exists receipt_filename text,
  add column if not exists receipt_mime text,
  add column if not exists receipt_data bytea;
