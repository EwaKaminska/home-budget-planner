# Home budget planner v2: rules for Claude

Read `PLAN.md` at the start of every session: it holds the current step, "Where we are" and every decision in force. `README.md` is for people (setup, features, structure). This file holds the standing rules of how we work; it stays in English.

## How to work with the owner
- The owner writes in Polish; reply in Polish.
- She is a designer, not a developer: explain in plain words, with a short table or example; say which tool does what.
- Work one step at a time (steps in `PLAN.md`). After each step: a short report, then wait for approval.
- Ask one question at a time (AskUserQuestion), with a preview when choosing a layout. When she types "stop", stop at once and wait; tell her what was already changed.
- If a request conflicts with the agreed model or an earlier decision, say so and ask before building.
- If a source she gives can't be seen, open it in a browser or ask. Never continue on guesses. Figma links: read them with the Figma tools (screenshot + metadata).
- After a change: a quick browser check matched to the size of the change; full checks at the end of a step or when saving, deleting or demo/own-data logic changes. Record decisions in `PLAN.md`.
- Never ask for passwords or keys in the chat; guide service setup click by click. Keys go to `app/.env`, test passwords to `app/.env.test` (both ignored by git), typed by the owner herself.

## Supabase
- Claude writes the SQL, saved in the repo (`app/supabase/migrations/`, numbered, each run once). Claude copies it to the clipboard (`pbcopy`); the owner pastes it into a new SQL Editor tab and clicks Run.
- Claude only reads through the Supabase connector (tables, advisors, counts) to check the result; never writes through it.
- Emails go through Resend (`no-reply@budget.digitalstory.pl`): Supabase's own by custom SMTP, the deletion emails by `pg_net` with the key in Vault (`resend_api_key`). Test accounts use `@example.com`, which never gets an email.
- Every new table needs grants for `authenticated` (as in `20261207000002_grants.sql`), or the app can't use it.

## Git
- The repo is `v2-full-app/` (GitHub `EwaKaminska/home-budget-planner`, public since 15 Dec 2026, branch `main`). Author set for this repo only, with the GitHub noreply email.
- Commit and push at the end of each approved step (and at sensible points inside a long step).
- Tag milestones, not every commit: each approved step (`step-6a-approved`, `step-6b-approved`...) and a safe point right before a risky change (`before-supabase`, `before-login`, `v1.0` at launch). Push tags too (`git push --tags`).
- Never commit: secrets (`.env`, `.env.*`), the Excel template (copyrighted) or the backup named `(4)`, real budget data, test screenshots (`app/*.png`).
- End of an approved step (the moment for a `/clear`): before tagging, review the whole `PLAN.md`: remove what is no longer needed, add every new decision, replace superseded decisions with the current ones (no history kept there), update status and "Where we are", and check that nothing needed for the next step lives only in the conversation or a temporary folder (tests go to `app/tests/`). Update the status box and Roadmap in `README.md`. Also compare the step list with the project's scope and stack: every part of the stack (e.g. Vue, Supabase, GitHub, Vercel, the email domain) needs its own step, or a clear place in one, described well enough to start; tell the owner about anything missing, merged without her agreement or described too thinly, before tagging (owner, 12 Dec 2026). Then commit, tag, push, and give the owner a ready prompt to paste after `/clear`. The prompt names only the next step (or part) and asks to start the dev server; it never repeats anything this file already says (reading `PLAN.md`, replying in Polish, one question at a time…), because this file is loaded in every session (owner, 11 Dec 2026).

## Folders
- `PLAN.backup.md`: `PLAN.md` as it was before the cleanup on 6 Dec 2026. Don't read it unless the owner asks.
- `html-prototype/`: steps 2-4. Reference for login, registration, onboarding, old tour. One file, opens with a double-click. Tests in `html-prototype/tests/` (`check.cjs`, `tour.cjs`; run with puppeteer-core from a temporary folder: `node check.cjs <path to index.html>`).
- `demo-data/`: the old demo budget, kept for `html-prototype/`. The v2 demo `app/src/budget/demo-budget.json` was made from it by `app/scripts/make-demo-v2.py`.
- `app/supabase/`: the database: `migrations/` (SQL run once each in the SQL Editor, in order), `tests/rls_check.sql` (rules check, run any time, all PASS), `RESTORE.md` (owner's guide to restore a deleted account).
- `app/`: the Vue app. Run `cd app && npm run dev`, open http://localhost:5173/. Design system page: http://localhost:5173/design-system (public by its link only, also on https://budget.digitalstory.pl/design-system; `?theme=light|dark`). shadcn-vue style vega, base color stone, Lucide icons.
- `app/src`: `i18n/en.ts` texts; `budget/` model (`types.ts` incl. `GROUP_FEATURES`), store with localStorage, totals, openings and demo (`store.ts`), money and formulas (`money.ts`), dates, recurrence; `month/` the Month page; `components/` own components (Picker, AmountInput, RepeatEditor, InfoTip, toasts, `icons.ts`); `settings/` the Settings page; `year/` the Year page; `tour/` the tour and start window; `auth/` login screens; `AppShell.vue` header, menu, demo bar, page switch.
- `../v1-simple-html`: the old app. Never change it.

## Code rules
- All UI text lives in `app/src/i18n/en.ts`; no text inside components.
- Colors: code uses only role classes from `app/src/style.css` (never a Tailwind palette class or a hex). After any color change, check the contrast table on `/design-system`.
- Icons: Lucide only, imported through `src/components/icons.ts`.
- Group behavior: change `GROUP_FEATURES` in `app/src/budget/types.ts`; don't add special entities per transaction type.
- reka-ui marks state with `data-state` (mapped in `style.css`). After `npx shadcn-vue add`: make sure it added no color variables or `@theme` lines, and replace any Tailwind palette class with a role.

## Checks
- `npx vue-tsc -b` and `npm run build` must pass (run inside `app/`).
- Browser checks: puppeteer-core with the local Chrome, from a temporary folder (`npm i puppeteer-core` there); the scripts are kept in `app/tests/` (copy them to that folder, dev server running). Copy `_login.cjs` with them. Every script takes the path to `app/.env.test` first (`node audit.cjs <path to app/.env.test> 1440`); `_login.cjs` logs in test account A (or B) through the Log in form, reads the passwords and never prints them; budget keys end with `:<user id>`. Tour and start-window checks make A a new account again (`{ first: true }`).
  - `audit.cjs [width]` numbers audit (`SCENARIO=unpaid` adds unpaid items in past months), `flow.cjs [width]` Settings click-through, `plan.cjs [width]` plan moving on delete, `cvd.cjs` color blindness, `tabs.cjs` phone tabs, `yearcheck.cjs` Year numbers, `auth.cjs [width]` login screens on the server (sends no email), `google.cjs [width]` the Google button and the way to Google and back (no Google login: Google blocks robots; the owner tests it by hand), `tour.cjs [width] [height]` the tour, `start.cjs [width] [height]` and `startwin.cjs [width]` the start window, `login.cjs [width]` log in / out and links, `restore.cjs [width]` the restore screen, `twotabs.cjs [width]` two tabs of one account, `profile.cjs [width]` Settings › Profile on the server, `shots.cjs` the screenshots, `lang.cjs [width]` Polish and English, `offline.cjs [width]` no internet, server problems, two tabs and devices, `emaillang.cjs [width]` the account's language in the login data (Supabase's emails follow it; sends no email), `sync.cjs` laptop ↔ phone on one account, `privacy.cjs [width]` the privacy page and its links.
  - Full checks = all of them: `tour.cjs` at 1440×900, 1024×768, 768×1024, 390×844, 360×640; `start.cjs` at 1440, 390, 360; `auth.cjs` and `google.cjs` at 1440 and 390; `audit.cjs`, `flow.cjs`, `plan.cjs` at 1440, 1024, 390; `startwin.cjs`, `login.cjs`, `restore.cjs`, `twotabs.cjs`, `profile.cjs` at 1440 and 390; `lang.cjs`, `offline.cjs`, `emaillang.cjs` and `privacy.cjs` at 1440 and 390; `sync.cjs` once; plus screenshots (`shots.cjs`) at 1440, 1024, 768 and 390/360 px, light and dark; no console errors.
  - `APP_URL=<address>` points a script at another address (default `http://localhost:5173`); on the live app (https://budget.digitalstory.pl) only `login.cjs`, `google.cjs` and `privacy.cjs` run, the other scripts read the app's code and need the dev server.
  - In zsh pass width and height as separate words (`node tour.cjs <path to app/.env.test> 390 844`), not one quoted string.
  - Store from a test: the page loads `/src/<name>.ts` twice (HMR `?t=`), so take the earliest loaded one (helper `__mod` in the scripts); return plain objects from `page.evaluate`, not reactive ones.
  - Load demo data with the "See an example budget" button; prefs live in localStorage `hbp-v2-prefs`.
- If the dev server shows errors after packages change, delete `node_modules/.vite` and restart it.
