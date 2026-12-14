-- Step 13 part 3: send the "removed tomorrow" email now, without waiting 29 days (run in the SQL Editor).
-- Works on the accounts in the trash right now (the owner's own test account, deleted from the app);
-- the date in the email is the real removal day. Change 'pl' to 'en' to see the English version.
-- Nothing else changes: the account stays in the trash until restored from the app.
update public.profiles set language = 'pl' where deleted_at is not null;
select left(email, 3) || '…' as account, private.send_trash_email(id, 'account-removed-tomorrow') as request
from public.profiles where deleted_at is not null;
