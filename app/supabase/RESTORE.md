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
