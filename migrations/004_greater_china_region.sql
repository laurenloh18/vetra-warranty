-- Fold Hong Kong / Macau into the single Greater China region code (CN).

update retailers set country = 'CN' where country in ('HK', 'MO');
update registrations set country = 'CN' where country in ('HK', 'MO');
update registration_attempts set country = 'CN' where country in ('HK', 'MO');
