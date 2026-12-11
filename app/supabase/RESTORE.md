# Restoring a deleted account (for the owner)

A deleted account waits 30 days in the trash, then the database removes it for good every night.
Usually the person restores it themselves: they log in and click "Restore".
If they write to you because they can't, do this (only within the 30 days):

1. Check that the email really comes from the account's address. If in doubt, ask them to log in instead.
2. Open https://supabase.com/dashboard and the project **Home-budget-planner**.
3. Left menu: **Table Editor**, then the table **profiles**.
4. Find the person's row: use **Filter**, column `email`, and type their email.
5. Their `deleted_at` column shows a date. Click that cell, clear it so it is empty (NULL), and save.
6. Done: they can log in and see everything as before. Write back to them.

No row with that email? Then the 30 days have passed and the account is gone for good; it can't be restored.

# Changing a person's email by hand (for the owner)

A person changes their own email in Settings › Profile: links go to the old and the new address, and the email
changes after both are opened. If they can't open the old mailbox any more (lost access, the address no longer exists),
they can't finish it, and they may write to you. Then you can change it for them.

Be careful: whoever controls the new address can then reset the password and open the account.
Change it only if you're sure the person is the owner of the account (for example: they write from the new address
and can tell you the account's name and roughly when they created it). If in doubt, don't.

If the account is in the trash (deleted), restore it first (above).

1. Open https://supabase.com/dashboard and the project **Home-budget-planner**.
2. Left menu: **SQL Editor**, then **+** (a new tab).
3. Paste the text below. Replace `old@example.com` and `new@example.com` with the real addresses (keep the quotes).
4. Click **Run**. The result should say one row was changed ("Success" with 1 row). 0 rows: the old address is wrong, check it.

```sql
-- Changes the login email of one account. The profile's email follows by itself (database trigger).
with u as (
  update auth.users
     set email = lower('new@example.com'),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         email_change = '', email_change_token_new = '', email_change_token_current = '',
         email_change_confirm_status = 0,
         updated_at = now()
   where email = lower('old@example.com')
  returning id
)
update auth.identities i
   set identity_data = i.identity_data || jsonb_build_object('email', lower('new@example.com')),
       updated_at = now()
  from u
 where i.user_id = u.id and i.provider = 'email'
returning i.user_id;
```

5. Write back to the person: they log in with the new email and their old password. If they don't remember the
   password, they click "Forgot password?" on Log in; the link goes to the new address.

"duplicate key" error: the new address already has its own account. Two accounts can't share an email.
