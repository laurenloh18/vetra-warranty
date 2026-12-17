-- Phone on blocked registration attempts (staff review).
alter table registration_attempts
  add column if not exists customer_phone text;
