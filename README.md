# Home Budget Planner

Plan and track a home budget month by month: income, expenses, bills, debt and savings
in one place, and what's left at the end of the month. A Year page shows the whole year
with a forecast. Every person sees only their own budget.

Stack: Vue 3 + Vite + TypeScript, Tailwind CSS v4 + shadcn-vue (reka-ui, Lucide icons),
Supabase (Postgres with row level security, login).

> **Status (14 December 2026):** v1.0 live at <https://budget.digitalstory.pl>
> (Vercel; the old `home-budget-planner-clarity.vercel.app` redirects there; every push to `main`
> updates it). Login on Supabase: email (register, confirm, log in, reset password; Settings ›
> Profile with name, email, password and delete account with 30 days in the trash) and Google
> (open to everyone). The budget, settings and profile photo are saved in the database, with a
> copy in the browser for no internet. Polish and English, also in the emails (sent through
> Resend from no-reply@budget.digitalstory.pl), including the two account-deletion emails.
> Privacy policy: <https://budget.digitalstory.pl/privacy.html> (linked from Log in, Create account
> and Settings › Data).
> See [Roadmap](#roadmap) and `PLAN.md` for details.

## Start here

You need [Node.js](https://nodejs.org) 20 or newer and git.

1. **Get the code.**
   ```bash
   git clone https://github.com/EwaKaminska/home-budget-planner.git
   cd home-budget-planner/app
   ```
2. **Install the packages.**
   ```bash
   npm install
   ```
3. **Add the keys.** Copy `app/.env.example` to `app/.env` and fill in the two values
   from the Supabase dashboard: the URL is the **API URL** in Project Settings › Integrations ›
   Data API without `/rest/v1/` at the end; the key is the **Publishable key** in Project
   Settings › API Keys (never the Secret key):
   ```
   VITE_SUPABASE_URL=https://....supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   Git ignores `.env` and `.env.*`, so keys never go to GitHub. Keep it that way.
4. **Start the app.**
   ```bash
   npm run dev
   ```
   Open <http://localhost:5173> and create an account (a confirmation email comes first), or
   use **Continue with Google** (only the Google test users listed in Google Cloud, until launch).

### How the login works

- Login, sign-up, confirmation and password reset run on Supabase Auth.
- **Continue with Google** (on Log in and Create account) logs in or creates the account; an
  existing account with the same email is joined (same budget). An account made by Google
  can add a password in Settings › Profile (then it logs in with the email too) and shows
  the Google photo until an own one is chosen. Google Cloud's consent screen is in Testing
  (only listed test users) until launch.
- Until step 13 the emails come from Supabase's built-in sender: it sends only to the
  project team's addresses, about 2 an hour.
- Everything is saved in the database: the budget, preferences, view choices, the profile
  photo, the tour and start-window answers. Without internet the changes wait in the browser
  (a bar says so) and are sent when the connection is back. Other tabs follow at once; another
  device gets the fresh budget when the person comes back to the app.
- **Log out** logs out this device only. A deleted account can be restored by logging in
  within 30 days.

### No data yet? Open the demo

- In an empty month click **See an example budget**, or choose **View demo budget**
  in the account menu.
- The demo shows every feature. Its December is always the current month.
- You can edit the demo. Changes disappear on **Back to my data** or a page reload.

### Work with an AI agent

The project is built with a coding agent (Claude Code). Open the `v2-full-app` folder
in the agent and tell it what you want to change.
Good first prompt: *"Read PLAN.md and README.md, start the app and tell me where we are."*
`PLAN.md` holds the current state and every decision in force. `CLAUDE.md` holds the
standing rules for the agent (it loads by itself in Claude Code).

## Features

**Month page**

- Month and year pickers, ‹ › and "Go to this month".
- **+ Add transaction**: pick one of the five groups; the form opens in place.
- Summary tiles: Balance now (with forecast end of month) and one tile per group.
  Hover or tap a tile for details (paid, to pay, total, plan, left).
- Each group is a card with its items. Groups with a plan switch between
  **Items** and **Categories** (a table with progress, total, plan and left per category).
- Status in one click: To pay → Paid (Expected → Received). The date becomes today,
  with "Change date" in the message.
- **Still to pay** card: overdue and upcoming items, marked paid with one click.
- Charts: **Structure** (donut: where the money goes) and **Balance** (line day by day,
  solid up to today, dashed forecast after).
- Repeating items like in Google Calendar (weekly, chosen weekdays, every X days,
  monthly, every X months, optional end date). Edit "Only this one" or "This and all future ones".
- Amount fields accept sums (`120+45,50*2`). Delete with **Undo**.
- Copy items from another month into an empty month.

**Year page**

- Tiles with yearly totals and "Balance · end of year".
- Chart "Month by month": in and out per month, plus the end-of-month balance line.
- Gray forecast from repeating items and plans (never saved).
- Insights: average monthly spending, most expensive month, months spent more than
  earned, savings rate, savings used for everyday spending.
- Table "Months of YYYY"; a month name opens that month.

**Settings** (under the avatar)

- **Profile**: photo, name, email change (confirmed from both
  addresses), password change, delete account (30 days in the trash).
- **Preferences**: language (Polski / English), currency (PLN / EUR / USD), theme (Light / Dark / Same as my device).
- **Categories**, **Places**, **Goals**: rename in place, plans per month, delete and
  move items to another category / place / goal.
- **Data**: download a backup (JSON) and restore it.

**Getting started**

- Login screens: log in, create account, check your email, reset password, restore a deleted account.
- A 12-step tour on demo data after the first login; **Take the tour again** in the account menu.
- A start window: currency and "How much money do you have today?".
- Light and dark mode everywhere, the button is always visible.
- Polish and English: the login screens follow the device (with a PL / EN switch), after login the account's language.

## The budget model in short

| Group | Plan | Status | Notes |
|---|---|---|---|
| Income | no | Expected / Received | future income is entered as Expected items |
| Expenses | yes | To pay / Paid | mostly shopping |
| Bills | yes | To pay / Paid | predictable fees |
| Debt | yes | To pay / Paid | loan payments |
| Savings | yes (deposits) | none, counts on its date | Deposit or Withdrawal; a withdrawal can be "Used for everyday spending" (warning) |

- **Balance now** = start of month + what came in − what went out (done items only).
- **Forecast end of month** = start of month + all items of the month.
- The start of a month carries over from the month before; you can correct it to match the bank.
- What a group can do is set in one place: `GROUP_FEATURES` in `app/src/budget/types.ts`.

Full rules: `PLAN.md`, section "Budget model (v2)".

## Database (Supabase)

The database is ready (step 8). Login and the profile use it since step 9, the budget data and settings since step 12.

- Project `Home-budget-planner`, free plan, region West EU (Ireland).
- **Row level security on every table**: a person can read, add, change and delete
  only their own rows. Not logged in: nothing.
- **Delete account = 30 days in the trash.** The data are hidden at once. The person can
  log in within 30 days and click "Restore". On day 30 at 23:59 Polish time a daily job
  (`trash-daily`) removes the account and all its data for good; the day before it sends
  a reminder email. Emails go through Resend (`no-reply@budget.digitalstory.pl`): Supabase's
  login emails by custom SMTP, the two deletion emails from the database (`pg_net`, the key in
  Vault as `resend_api_key`). Test accounts (`@example.com`) never get an email.
  The owner's manual way back: `app/supabase/RESTORE.md`.
- Demo data never go to the database.

### How changes are made

The SQL files live in `app/supabase/migrations/`, numbered, each run **once**, in order,
in the Supabase *SQL Editor*:

1. `20261207000001_schema.sql`: tables, rules, guards, new-account trigger, trash job.
2. `20261207000002_grants.sql`: opens the tables to logged-in people (new Supabase
   projects don't do it by themselves). **Every new table needs the same grants**, or the app can't use it.
3. `20261213000003_profile_photo.sql`, `…0004_other_guard_fix.sql`, `…0005_rule_items_unique.sql` (step 12).
4. `20261214000006_trash_emails.sql`, `20261214000007_trash_split.sql`: the deletion emails and the 23:59 job (step 13).

Check the rules any time with `app/supabase/tests/rls_check.sql` (SQL Editor; when asked,
choose "Run without RLS"). Last result: 38 of 38 PASS (14 Dec 2026).

## Data model

Amounts are stored in grosze (whole numbers), months as `YYYY-MM`. Every row has `user_id`.

| Table | Purpose |
|---|---|
| `profiles` | Name, email, currency, language, theme, tour seen, start done, `deleted_at` (trash). Created by a trigger on sign up. |
| `group_plans` | Default monthly plan per group. |
| `categories` | Categories per group; built-in "Other" can't be renamed or deleted; one-month categories. |
| `places` | Where money goes / comes from, marked for the groups it's used in; built-in "Other". |
| `goals` | Name, optional target and deadline. |
| `recurrence_rules` | Repeating items; `done_dates` = dates already made or deleted on purpose. |
| `items` | All five groups in one table; a rule's item is unique per rule and date (no duplicates from two devices). |
| `month_plans` | A plan changed for one month (group or category). |
| `openings` | A corrected start of a month. |

## Project structure

```
v2-full-app/                 the git repository
  PLAN.md                    current state and decisions (read this first)
  app/                       the Vue app
    src/
      auth/                  login screens and their checks
      budget/                the model: types, store, money and formulas, dates, recurrence, year, demo data
      month/                 the Month page (tiles, sections, Categories table, charts, Still to pay)
      year/                  the Year page (tiles, chart, insights, table)
      settings/              the Settings page, one file per tab
      tour/                  the tour and the start window
      components/            own components (Picker, AmountInput, RepeatEditor, InfoTip, toasts, icons) and shadcn ui/
      design-system/         the /design-system page and the contrast checks
      lib/supabase.ts        the Supabase client
      i18n/en.ts, pl.ts      all UI text, English and Polish (no text inside components)
      style.css              colors: primitives, roles, Tailwind classes
      AppShell.vue           header, menu, demo bar, page switch
    supabase/
      migrations/            database changes, run once each, in order
      tests/rls_check.sql    row level security check
      tests/trash_email_test.sql  sends the "removed tomorrow" email now (a test)
      emails/                email texts in Polish and English (Supabase's three are pasted into
                             Authentication › Emails; the two deletion ones live in private.email_texts)
      RESTORE.md             how to restore a deleted account by hand
    public/privacy.html      the privacy policy (Polish and English), served as /privacy.html
    tests/                   browser checks (puppeteer)
    scripts/                 palette, demo data and email text generators
    vercel.json              Vercel: Vite build, every page address opens the app
  html-prototype/            steps 2-4: the first clickable prototype (one HTML file)
  demo-data/                 the old demo budget, used by html-prototype/
```

## Design system

- Open <https://budget.digitalstory.pl/design-system> or, locally, <http://localhost:5173/design-system>
  (add `?theme=light` or `?theme=dark`). Public, but only by its link: nothing in the app links to it
  and search engines are asked not to list it.
- Built on shadcn-vue's own components. Calm look: small radius, flat buttons, no colored pills.
- Colors in three layers in `app/src/style.css`: primitives (palettes 50-950) → roles
  (`primary`, `income`, `expenses`, `bills`, `debt`, `savings`, …) → Tailwind classes.
  Code uses only role classes.
- Contrast: WCAG AA, checked live on the design system page, light and dark.
  Group colors are also checked for color blindness.
- Icons: Lucide only, outline, line width 1.5.

## Commands

Run them inside `app/`.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app at <http://localhost:5173> |
| `npm run build` | Checks the types (`vue-tsc`) and builds the app into `dist/` |
| `npm run preview` | Serves the built app |
| `npx vue-tsc -b` | Checks the types only |

### Browser checks

The scripts in `app/tests/` drive the app in Chrome (puppeteer-core) and compare the screen
with numbers computed from the raw data. They log in two test accounts (A and B, made in the
Supabase dashboard); their emails and passwords are in `app/.env.test` (ignored by git, typed
by the owner), which every script gets as its first argument. Run them from a temporary folder
with the dev server on. `APP_URL=<address>` points a script at another address (e.g. the
Vercel test version); there only `login.cjs` and `google.cjs` run, the others read the app's
code and need the dev server:

```bash
mkdir -p /tmp/hbp-checks && cp app/tests/*.cjs /tmp/hbp-checks && cd /tmp/hbp-checks
npm i puppeteer-core
node audit.cjs <path to app/.env.test> 1440       # numbers audit (SCENARIO=unpaid for unpaid items)
node tour.cjs <path to app/.env.test> 390 844     # the tour on a phone (width and height as two words)
APP_URL=https://budget.digitalstory.pl node login.cjs <path to app/.env.test> 1440
```

| Script | Checks |
|---|---|
| `audit.cjs` | every number on the Month page, 15 demo months |
| `yearcheck.cjs` | Year numbers (rows = Month, forecast, plans, end of year) |
| `flow.cjs` | Settings click-through |
| `plan.cjs` | plans moved when a category is deleted |
| `auth.cjs` | login screens on the server (sends no email), two accounts in one browser |
| `google.cjs` | the Google button and the way to Google and back (no Google login: Google blocks robots) |
| `login.cjs`, `restore.cjs`, `twotabs.cjs` | log in / out and links, restoring a deleted account, two tabs of one account |
| `profile.cjs` | Settings › Profile on the server (name, email, password, delete) |
| `tour.cjs`, `start.cjs`, `startwin.cjs` | the tour and the start window |
| `sync.cjs`, `offline.cjs` | laptop ↔ phone on one account; no internet, server problems, two tabs and devices |
| `lang.cjs` | Polish and English: device language, the switch, a new account in Polish, the demo |
| `cvd.cjs`, `tabs.cjs` | color blindness, phone tabs |
| `shots.cjs` | screenshots of the main pages, five widths, light and dark |

`_login.cjs` is the shared login the scripts use; copy it with them.

## Roadmap

| # | Step | Status |
|---|---|---|
| 1-4 | HTML prototype: login, settings, demo, onboarding | Done |
| 5 | Vue app and design system | Done |
| 6a | Budget model: Month, Year, Settings, demo | Done |
| 6b | Login screens, tour, start window on components | Done |
| 7 | GitHub repository | Done |
| 8 | Supabase database with row level security | Done |
| 9 | Email login: register, confirm, log in, reset password, account | Done |
| 10 | Google login | Done |
| 11 | Vercel test version | Done |
| 12 | Budget data, settings and backup in the database; Polish language | Done |
| 13 | Own domain: the app's address and email with our texts | Done |
| 14 | Final checks, privacy policy and launch (v1.0, Demo Day) | Done |

Ideas and fixes for later: [`IDEAS.md`](IDEAS.md) (turned into GitHub issues after launch).

## Safety rules for this repository

- Never commit keys or passwords: `app/.env` and `app/.env.test` stay on your computer.
- Never commit the Excel template (copyrighted) or real budget data.
- Milestones have git tags (`step-9-approved`, `before-login`, …): a safe way back.
