# Email texts (Supabase › Authentication › Emails)

Pasted by the owner into the Supabase dashboard (step 13 part 2). The files here are the source; after a change, paste them again.
Each template holds the English and the Polish text; Supabase picks one by the account's language in the login data
(`user_metadata.language`, kept by the app: sent at sign-up and after every login or language change). No language: English (owner, 14 Dec 2026).
The texts are made by `app/scripts/make-emails.py` (edit the texts there, run `python3 app/scripts/make-emails.py app/supabase/emails`).

| Template in Supabase | Subject (paste into "Subject") | Body (paste into "Body", Source) |
|---|---|---|
| Confirm sign up | `confirm-signup.subject.txt` | `confirm-signup.html` |
| Reset password | `reset-password.subject.txt` | `reset-password.html` |
| Change email address | `change-email.subject.txt` | `change-email.html` |

With "Secure email change" on, Supabase sends the change email to both the old and the new address, so its text fits both.
Sender (Supabase › SMTP Settings): Home Budget Planner <no-reply@budget.digitalstory.pl>, through Resend.

## Our own emails (step 13 part 3: sent by our function through Resend, not by Supabase Auth)

Each file holds the English block (`<!-- en -->`) and the Polish block (`<!-- pl -->`); the function sends the one of the
account's language (`profiles.language`). Made by `app/scripts/make-emails.py` too.

| When | Subject EN | Subject PL | Body |
|---|---|---|---|
| Right after Delete account | Your Home Budget Planner account has been deleted | Twoje konto w Home Budget Planner zostało usunięte | `account-deleted.html` |
| 1 day before the account is removed for good (daily job) | Your Home Budget Planner account will be removed tomorrow | Jutro Twoje konto w Home Budget Planner zostanie usunięte | `account-removed-tomorrow.html` |

Since step 13 part 3 these texts live in the database (`private.email_texts`, migration `20261214000006_trash_emails.sql`): after a change here, add a migration that updates that table.

Filled in by the function: `{{name}}`, `{{date}}` (the day it is removed for good, written in the email's language), `{{loginUrl}}`.
