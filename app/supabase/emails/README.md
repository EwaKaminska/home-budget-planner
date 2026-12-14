# Email texts (Supabase › Authentication › Emails)

Pasted by the owner into the Supabase dashboard (step 13 part 2). The files here are the source; after a change, paste them again.
Each template holds the English and the Polish text; Supabase picks one by the account's language in the login data
(`user_metadata.language`, kept by the app: sent at sign-up and after every login or language change). No language: Polish.
The texts are made by `app/scripts/make-emails.py` (edit the texts there, run `python3 app/scripts/make-emails.py app/supabase/emails`).

| Template in Supabase | Subject (paste into "Subject") | Body (paste into "Body", Source) |
|---|---|---|
| Confirm sign up | `confirm-signup.subject.txt` | `confirm-signup.html` |
| Reset password | `reset-password.subject.txt` | `reset-password.html` |
| Change email address | `change-email.subject.txt` | `change-email.html` |

With "Secure email change" on, Supabase sends the change email to both the old and the new address, so its text fits both.
Sender (Supabase › SMTP Settings): Home Budget Planner <no-reply@budget.digitalstory.pl>, through Resend.

## Our own emails (step 13: sent by our function through the email service, not by Supabase Auth)

| When | Subject | Body |
|---|---|---|
| Right after Delete account | Your Home Budget Planner account is deleted | `account-deleted.html` |
| 1 day before the account is removed for good (daily job) | Your Home Budget Planner account will be removed tomorrow | `account-removed-tomorrow.html` |

Filled in by the function: `{{name}}`, `{{date}}` (the day it is removed for good), `{{loginUrl}}`.
