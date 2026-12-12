# Email texts (Supabase › Authentication › Emails)

Pasted by the owner into the Supabase dashboard (step 9, part A3). The files here are the source; after a change, paste it again.

| Template in Supabase | Subject | Body |
|---|---|---|
| Confirm sign up | Confirm your email for Budget planner | `confirm-signup.html` |
| Reset password | Reset your Budget planner password | `reset-password.html` |
| Change email address | Confirm your new email for Budget planner | `change-email.html` |

With "Secure email change" on, Supabase sends the change email to both the old and the new address, so its text fits both.

## Our own emails (step 13: sent by our function through the email service, not by Supabase Auth)

| When | Subject | Body |
|---|---|---|
| Right after Delete account | Your Budget planner account is deleted | `account-deleted.html` |
| 1 day before the account is removed for good (daily job) | Your Budget planner account will be removed tomorrow | `account-removed-tomorrow.html` |

Filled in by the function: `{{name}}`, `{{date}}` (the day it is removed for good), `{{loginUrl}}`.
