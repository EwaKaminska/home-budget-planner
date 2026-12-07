# Home budget planner v2: plan

Work one step at a time. After each step: short report, then wait for approval.
This file holds the current state and the decisions in force. Superseded decisions are removed, not kept as history.

| # | Step | Status |
|---|---|---|
| 1 | Folders and plan file | Done |
| 2 | Login and registration screens (HTML prototype) | Done |
| 3 | Profile, settings and demo data (HTML prototype) | Done |
| 4 | Onboarding with a rerun button (HTML prototype) | Done |
| 5 | Vue 3 + Vite + TypeScript + Tailwind CSS + shadcn-vue project (local only) and a design system page (`/design-system`), light and dark; approve | Built, waiting for approval |
| 6a | New budget model: clickable prototype of Month, Year, Settings and demo in the Vue app (data in the browser, no login), in three parts (1 Month; 2 Settings; 3 Year and demo); owner clicks through each part; approve | Part 1 (Month) built and reworked with the owner; more large changes coming |
| 6b | Move login, registration and onboarding onto components; new tour; approve | |
| 7 | GitHub repository | |
| 8 | Supabase database with row level security | |
| 9 | Email login: register, confirm, log in, reset password | |
| 10 | Google login | |
| 11 | User data, settings and backup import | |
| 12 | Vercel test version | |
| 13 | Final checks and launch | |

## Where we are (6 December 2026)
- Step 6a part 1 (Month view) is built. On 6 Dec 2026 the Month view was reworked with the owner: Items | Categories switch in each section (plans live there now), chart box with Structure / Balance, "Still to pay" card, "+ Add transaction" menu (see "Month view (as built)"). First fixes after her review done the same day (sticky row covering tiles, phone overflow, Income without the switch, three-step bars, group summary in the header, phone item rows). She is still checking; the Balance chart is on trial.
- Year and Settings are placeholder pages until parts 2-3.
- Open, not yet done:
  - Numbers audit, last step: final pass (light/dark, computer/phone, sums add up).
  - Check the group colors (Income blue, Expenses magenta, Bills amber, Debt violet, Savings teal) for color blindness as neighbors; the error red #CB0252 sits close to magenta (Expenses) and plum (primary).
  - Owner's final brand colors: still to come.

## Budget model (v2)

Groups and items
- Five groups: Income, Expenses (mostly shopping), Bills (predictable fees), Debt (loan payments), Savings. Each group has its own categories.
- An item has: title, category, place (default "Other"), amount (one amount), date (default today), status, optional goal, note, recurrence. It counts in the month of its date.
- Savings items are Deposit or Withdrawal. A withdrawal has a switch "Used for everyday spending" (off by default; `purpose` = 'everyday' / 'planned'): taking a holiday fund for the holiday is fine, using savings for everyday costs is a warning sign.
- Status: Income "Expected / Received"; Expenses, Bills, Debt "To pay / Paid". Same value in the data, different words. Savings have no status: an item counts as done on its date (likely a standing transfer); a future one is "Scheduled".
- Marking Paid/Received sets the date to today at once; a short message "Paid today · Change date" lets you fix it. The old due date is not kept. If the month changes, the item moves to that month.

Group features: one data model, behavior set per group
- Every group stores the same data (items, categories, plans). What a group uses is set in one place, `GROUP_FEATURES` in `app/src/budget/types.ts`; the UI and sums read it through `has(group, feature)`. Changing a group's behavior = one line, no data to move. Don't add special entities per transaction type; add a feature switch instead.

| Group | plan | status (marked by hand) | direction (deposit / withdrawal) |
|---|---|---|---|
| Income | no: future income is entered as Expected items, not as one planned sum | yes | no |
| Expenses, Bills, Debt | yes | yes | no |
| Savings | yes (deposits only) | no: counts on its date | yes |

- plan off: no plan label, no Plan and Left columns in its Categories view; stored plans are kept, just not used.

Money and balance
- Start of month (opening balance): carried over from the end of the month before (its start + all its items); the person can correct it for any month to match the bank (`openings` in the budget; the correction carries on to later months). The first month with data starts at 0 unless corrected.
- Balance now = start + what came in − what went out, done items only. Forecast end of month = start + all items.
- Came in = received income + savings withdrawals. Went out = paid expenses, bills, debt + savings deposits.
- Total = paid + to pay (received + expected; deposited + scheduled). The same word means the same number everywhere: tile popover, Categories view column, section header.

Categories, places, goals, plans
- A category added in Settings is general (every month). A category added from a month (via "+ Add …") belongs to that month only, unless "Use in every month" is switched on. Settings › Categories lists those under each group in a folded list "One-month categories", with their month and a "Use in every month" button.
- A month shows only categories that have items or a plan in it; pickers always list all (general + that month's own).
- Places: one list; each place is marked for the groups it's used in. "Other" is in every group. A place added from an item gets that item's group.
- Goals: name, optional target amount and deadline; shows "saved X" (Savings deposits − withdrawals with this goal) and "spent Y" (outflows with this goal).
- Plans (optional, only groups with `plan`): a default monthly plan per group and per category in Settings; a section's Categories view can change it for one month. A group with no plan of its own uses the sum of its category plans. Items still to pay are part of the plan, not added to it. Savings plan = deposits; withdrawals don't count against it. Over plan = Total > plan (spending groups).
- Account (for the later Assets module): optional field on Savings items, in the data only, no UI yet. Place and account are two layers: an account belongs to a place (XTB › IKE). Do not build the Assets module now.

Recurrence
- Like Google Calendar: weekly, chosen weekdays, every X days, monthly, every X months; optional end date.
- Items are created only when the current or a future month is opened; never in past months, never before the rule's start. A created item is a normal item with status To pay/Expected.
- Editing, deleting or stopping asks "Only this one / This and all future ones" in a bar inside the form (no window), on save or delete, never before. "All future" also changes future items already created. Past items never change.
- The Year view shows not-yet-created future recurrences as a gray forecast, calculated from the rules and not saved.
- Copy from another month: copies items as To pay/Expected on the same day of the new month, skips recurring items, copies one-month plan changes. Offered in an empty month next to "+ Add".

## Month view (as built)

Header
- Large month and year pickers (separate), ‹ › side by side after the year, then a calendar-check icon "Go to this month" (only when another month is open). The month list marks the current month "December · now" (wider screens only; it doesn't fit on phones).
- "+ Add transaction ▾": one filled primary button with a menu of the five groups, no window (`src/month/AddMenu.vue`). From 768 px (its own threshold, not the right column's 1024 px; owner, 6 Dec 2026, so it doesn't jump down on a narrower computer window): at the right end of the month row; that row sticks under the app header when scrolling (its background reaches 8 px around it without covering the tiles). Below 768 px (phones): the button sticks to the bottom right of the screen (page has extra bottom space for it). Choosing a group opens the usual inline form where that section's own "+ Add" opens it (bottom of the section), scrolls it to the middle of the screen, cursor in Title. The quiet "+ Add" at the bottom of each section stays (owner's choice).

Summary tiles (`src/month/SummaryTiles.vue`, from the owner's Figma design, file "Home-Budget-Planner", Drafts page)
- Progressive disclosure: level 1 the big number; level 2 small icons + amounts on the bottom line; level 3 a details popover.
- Every tile: 12 px padding, Lucide icon 16 px (`quiet-icon`) + name 10 px semibold; big number bold in `figure` (24 px Balance, 20 px groups), currency smaller; one quiet 12 px bottom line (currency 10 px). Tiles in a row keep the same height.
- Balance (Wallet): big = Balance now (red below zero). Bottom: →| (arrow-right-to-line) + forecast end of month; no plus; when money will run out, a red minus and red amount. Popover: Opening balance (click to correct; "from last month" or "edited · Reset", Reset's tooltip names the carried-over amount), Came in (from earnings / from savings, warning triangle when used for everyday spending), Went out, Balance now, Forecast end of month.
- Group tiles: Income Coins, Expenses CreditCard, Bills Receipt, Debt HandCoins, Savings PiggyBank. Big number = paid / received / deposited. Plan top right (Target icon, 10 px) only when a plan is set.
- Bar (4 px): only what is paid, gray rest. Its end = the plan; no plan set (or plan off) → the end is the Total of the entered items, so debts due this month show progress without a plan. That made-up plan is never shown as a plan.
- Bottom line: over a set plan → calendar-clock + red minus + amount over; else to pay / expected / scheduled → rotate-cw-fading-clock + amount. Savings adds arrow-up-right + withdrawn.
- Popovers: Paid/To pay (Received/Expected; Deposited/Scheduled), a line, Total (medium weight), Plan, Left in plan or Over plan (red) / Left to save (= plan − Total). Savings ends with Withdrawn; when a withdrawal was for everyday spending: an amber triangle by the Savings name and by "Withdrawn", and under a line "⚠ Used for everyday spending".
- Popover behavior: hover opens on computers; leaving the tile closes after 200 ms so the mouse can move into it; inside it stays open (also while editing); a click pins it; Esc or a click outside closes. Tap/Enter on phones and keyboards.
- Phones: compact rows one under another (icon + name left, one amount right; no plan, bar or bottom line). Balance also shows the forecast under its amount, on purpose taller (most important tile).

Right column: chart box, then "Still to pay"
- Charts only (owner, 6 Dec 2026). Switch Structure / Balance, last choice remembered (`prefs.chartNow`).
- Structure: donut (176 px) with a legend under it (12 px, amounts and percents) of Expenses, Bills, Debt, Savings (deposits). A small "Total / Paid" switch top right (Structure only, default Total, `prefs.structureScope`): Total out = paid + to pay, Paid out = paid only.
- Balance (`src/month/BalanceChart.vue`, on trial): one line, balance day by day; solid up to today (done items only, so today = Balance now), dashed after (forecast; overdue open items count today), so the end = Forecast end of month. Past months all solid, future months all dashed. Scale starts at 0; a red dotted 0 line when it goes below zero. Day ticks 1 / 15 / last; filled dot = today, open dot = end. Under it: Start · Today · End of month. Hover/touch: crosshair with day and amount ("forecast" after today).
- "Still to pay" card (`src/month/StillToPay.vue`), simple, repeats nothing from the tiles: big number = unpaid Expenses + Bills + Debt of this month (savings not included). List in two groups: "Overdue" (date passed, not paid; in the current month also unpaid items of earlier months) and "Upcoming". Row: date dd.mm (year only for another year; overdue dates red), title (wraps; click = open the item in its section), amount, empty circle = mark Paid (Paid today, so an earlier month's item moves into this month; toast "Paid today · Change date"). Earlier months' items are listed but not added to the big number; then an info icon next to it says so. First 5 rows, "Show all (N)" expands in the card; empty: "Nothing left to pay this month."
- Computers: the column sticks under the header and month row while it fits; when taller it scrolls with the page until its end shows, then stays (`MonthView.vue`, `columnStyle`).
- Phones: tiles → Still to pay → lists → chart last. The page grid's single column is `minmax(0,1fr)`: an auto column grew 14 px wider than a 360 px screen and ate the right margin.

Sections and rows
- Each group is a card; its header shows the name, a switch `Items | Categories` (icons List / Tags with labels on computers, icons only on phones, owner 6 Dec 2026) and, in Items, the Total with currency; rows show amounts without currency. The switch only for groups with `plan` (no switch on Income: no value there, owner 6 Dec 2026); remembered per section (`prefs.sectionView`; default Items). Opening the form (edit or add) switches the section to Items.
- In Categories the header carries the whole group (owner's choice, 6 Dec 2026; replaces a "Whole group" row and icon versions she found unreadable): top right, where Items shows its Total, aligned right in two lines: "3 339,31 / 4 000 zł ↺" (Total / Plan; plan editable, ↺ = back to the default) and "Left 660,69 zł" (label and amount in one style, small and muted like the table's column headers, 12 px, 4 px below the first line; tooltips on the amounts (`components/InfoTip.vue`: hover/focus on computers, tap on phones, a second tap or a tap outside closes): Total = "Paid X · To pay Y" (Savings Deposited / Scheduled), Left = "Plan X − Total Y", Plan = "Plan for December 2026" (+ "· default X" when changed for this month; hover only, a tap edits it); the whole line red below zero; Savings "Left to save"). The group keeps its Left: the main answer of this view and the overspending signal. No plan: "1 840,00 zł" then "Set plan". Phones (below 640 px; owner, 6 Dec 2026): one line under the name, Total / Plan on the left and Left on the right (no plan: Total left, "Set plan" right), 13 px, 2 px lower than the gap would put it so it sits closer to the bar than to the name; from 640 px the two right-aligned lines, 14 px. Then the group's three-step bar, and right under it (above the divider) the bar's legend in 10 px (owner's choice).
- Categories view (`src/month/CategoryTable.vue`; rows built in `planRows.ts`): a table Category / Progress / Total / Plan / Left (plain word headers, no icons). Calm (owner, 6 Dec 2026): rows in one size and weight, 13 px regular, no bold (a negative Left is red; a plan is a little lighter, muted, with a dotted underline; "Set plan" same size); column headers 12 px muted. One grid for the whole table (header and rows are subgrids): each number column is as wide as its widest value, same in every row, with equal small gaps (8 px phones, 16 px computers; owner, 6 Dec 2026). Computers: wide name and bar columns (1.5fr each). The place for ↺ next to plans is kept only when some row shows ↺.
- Progress (`ProgressBar.vue`), in three steps so it's clear why a bar isn't full (owner, 6 Dec 2026): Paid (solid group color), To pay (group color, striped), Left in plan (gray); Savings: Deposited / Scheduled / Left to save. Its end = the plan, or the Total without a plan or when over it (then a dark tick marks the plan). Hover: "Paid X · To pay Y · Left in plan Z" (or "Over plan"); the same text for screen readers.
- Plan (`PlanCell.vue`): same size and weight as the amounts around it, a little lighter (muted), dotted underline = can be edited; click to edit for this month (empty = no plan this month); "Set plan" when none. A plan changed for this month shows a small RotateCcw icon after the amount (tooltip only "Use default (X)", or "Remove plan for this month" when there is no default; click = back to the default); in the table its place is kept on every row so the amounts line up. Left: strongest, below zero red for spending groups; Savings Left = plan − deposits, stops at 0; "–" without a plan. Only categories with items or a plan show; "Show all categories (N more)" lists the rest so a plan can be set on them. Phones: the name takes the first line (never broken mid-word); bar and numbers on the second.
- Row columns: Date (03.12.2026) / Title / Place (12 px gray) / Category (neutral gray chip, the only allowed chip) / Amount / Status / Edit + Delete icons. Shared in `month/itemCols.ts`: fixed columns only as wide as needed (Date 5.5 rem, Amount 6 rem, Status 2.75 rem, icons 4 rem); Title, Place, Category stretch 2 : 0.8 : 1.2; gaps 12 px, 8 px on 1024–1279 px where the card sits next to the right column, so names keep their room (owner, 6 Dec 2026).
- Item rows on phones (owner, 6 Dec 2026): no Edit/Delete icons (a tap on the row opens the form, which has Delete). Line 1: title (wraps, never cut) + amount; line 2: date · category chip · place (wraps); the status circle on the right over both lines. Very faint lines between rows. Goal, note and recurrence as small icons by the title; their preview shows only when hovering those icons.
- Status is an icon only: empty circle = To pay / Expected, green check = Paid / Received (word on hover, full text for screen readers). Savings rows have no status; withdrawals show as a gray "−X".
- Adding and editing use the same form in place of the row: all fields visible, Save and Cancel, Tab/Shift+Tab move, Enter saves, Esc cancels. After saving a new item a fresh empty form opens; after an edit the form closes. Field layout (owner, 6 Dec 2026): one grid whose columns follow the form's own width (container query), Note always the widest (a full line). 4 columns (form ≥ 768 px): Title Title Amount Date / Category Place Status Goal / Note. 3 columns (≥ 512 px, e.g. next to the right column on 1024–1279 px screens): Title Title Amount / Date Category Place / Status Goal Goal / Note. 2 columns (phones): Title / Amount Date / Category Place / Status Goal / Note. Savings have no Status: Goal takes its room. Then Repeat. Native controls follow the app's theme (`color-scheme` light/dark), so the date's calendar icon is light in dark mode. The form keeps its own Delete. "+ Add" is a quiet gray button at the bottom right of each section.
- Deleting: no window, a message "Deleted · Undo". A repeating item first asks in the row: "Only this one / This and all future ones / Cancel".
- Category, place and goal pickers have search and "+ Add …". Amount fields accept formulas (+ − * / and brackets, comma or dot); on leaving: the result, on entering again: the formula; a wrong formula is clearly marked.
- Amount format follows the currency: PLN "1 234,56 zł", EUR "1 234,56 €", USD "$1,234.56".
- Windows (modals) only for: deleting a category, place or goal that items use; Delete account; restoring a backup.

Rejected ideas (6 Dec 2026): one merged list for all groups, Plan/Track modes, tiles as tabs, "Safe to spend" as the big Balance number, an "Only to pay" filter over the lists (the Still to pay card covers it).

## Navigation, settings, demo
- Top menu: Month · Year. Settings is under the avatar. The home icon and app name open the current month.
- Header light/dark button changes the theme now and is remembered in this browser; Settings sets the default (Light / Dark / System).
- Settings tabs: Profile (photo, name, email, password, Delete account at the bottom), Preferences (language: English until step 11; currency; default theme), Categories, Places, Goals, Data (backup download/restore). Preferences save at once; "Save changes" only in Profile and password. Plans in Settings only for groups with `plan`.
- Demo: "See an example budget" in an empty month (only when the user has no items at all); "View demo budget" in the avatar menu; a bar "You're viewing demo data. Changes aren't saved." with "Back to my data". Demo can be edited; changes disappear on "Back to my data" or reload. Demo data (`app/src/budget/demo-budget.json`) shows every feature; its dates shift so its December is always the current month; it starts with 25 000 zł on 1 January (its months mostly overspend).
- All UI text lives in `app/src/i18n/en.ts`; no text inside components. No compatibility with old backups (no real user data yet).

## Design system (step 5)
- Built on shadcn-vue's own components and look (owner's choice, 4 Dec 2026).
- Colors: three layers in `app/src/style.css`:
  1. Primitives: palettes plum, neutral, red, blue, amber, magenta, teal, violet, green; steps 50-950, same OKLCH lightness per step. Made with `app/scripts/make-palette.mjs` (command at the top of the file). Red is built around #CB0252 (red-600 is exactly #cb0252). For the owner's final colors: rerun with her base colors, replace only this layer, check the contrast table.
  2. Roles: shadcn-vue names (`primary`, `muted-foreground`...) plus budget roles: `income` (blue), `expenses` (magenta), `bills` (amber), `debt` (violet), `savings` (teal), `plan`, `remaining`, `done` (green check), `warning` (amber triangle), `figure` (big numbers), `quiet-icon`; `destructive` = red-600 light / red-300 dark. Each role points to a primitive with `var()`, never a hex; dark mode points to other steps. A role name must not be a word Tailwind uses after `text-`/`bg-`/`border-` (left, right, center, top, start, end, auto, none...).
  3. Tailwind classes (`@theme inline`). Code uses only role classes; Tailwind's own palette is off (`--color-*: initial`).
- Contrast: WCAG AA. Text 4.5:1; borders, focus ring, checked controls, bars and icons 3:1. The `/design-system` page checks every pair live (`src/design-system/tokens.ts`); all pass in light and dark. After any color change, check it. Small amounts use `muted-foreground` (Figma's #a8a1a3 fails AA at 12 px).
- Mood: Dribbble "Dark FinTech: Wallet Identity exploration" (shots/27340109) and Nexule. Mood only, no copying.
- Calm components: small radius, flat buttons and bars (a gradient was tried and looked bad), no colored badge pills, no decorative rings or shapes.
- Icons: Lucide only (`@lucide/vue`), outline, line width 1.5, in the text color; no icon in a filled circle; icon-only buttons have an `sr-only` label; no decorative icons. Our screens import icons from `src/components/icons.ts` (they show on the design system page). Exception: the Google button keeps Google's logo.
- Must fix: clear button variants and sizes; form fields always show labels (also on phones); select arrows always in the same place.

## Decisions (other steps)
- Password: at least 8 characters, 1 letter, 1 number, 1 special character. Google login too.
- New users confirm their email. Emails come from the owner's own domain (step 9).
- Public GitHub repository: no secrets, no Excel template (copyrighted).
- English only until the database is ready; Polish is added in step 11 and becomes the default.
- Currency per user: PLN (default), EUR or USD. It changes the symbol only.
- A light/dark button is always visible, also on the login screens. Log out is a text button.
- Tour: popovers on demo data, once per account, only in the tab where the person logged in; "Take the tour again" in the account menu; "Skip tour" is a quiet gray text button. Rewritten for the new model in step 6b; off in 6a. Phone tour card is a bottom sheet: swipe left = next, right = back, down = close, only after a long swipe (≥180 px and 60% of the sheet); a thumb on the sheet never scrolls the page.

## Notes for later steps
- Settings › Categories on phones: never cut names to one letter (the old app did).
- Step 8: tables for items (incl. `purpose`, optional account), categories (general or one-month), places (with groups), goals, plans (default and per month), month openings, recurrence rules. Keep one item table for all groups (see Group features). Recurrence must not create duplicates when two devices open the same month.
- Step 9: Supabase's password rules don't match ours; enforce them on the server too. After registration always show "Check your email".
- Step 13: a privacy policy.
- After launch (requested): NBP exchange rates; keep the original amount and currency.
- Later (owner): the whole design system in Figma.

## Folders
- `html-prototype/`: steps 2-4. Reference for step 6b only (login, registration, onboarding, old tour). One file, opens with a double-click. Tests in `html-prototype/tests/` (`check.cjs`, `tour.cjs`; run with puppeteer-core from a temporary folder: `node check.cjs <path to index.html>`).
- `demo-data/`: the old demo budget, kept for `html-prototype/`. The v2 demo `app/src/budget/demo-budget.json` was made from it by `app/scripts/make-demo-v2.py`.
- `app/`: the Vue app. Run `cd app && npm run dev`, open http://localhost:5173/. Design system page: http://localhost:5173/design-system (dev only; `?theme=light|dark`). shadcn-vue style vega, base color stone, Lucide icons.
- `app/src`: `i18n/en.ts` texts; `budget/` model (`types.ts` incl. `GROUP_FEATURES`), store with localStorage, totals, openings and demo (`store.ts`), money and formulas (`money.ts`), dates, recurrence; `month/` the Month page (`MonthView`, `MonthNav`, `AddMenu`, `SummaryTiles`, `ChartBox`, `DonutChart`, `BalanceChart`, `StillToPay`, `GroupSection`, `CategoryTable`, `ItemRow`, `ItemForm`); `components/` own components (Picker, AmountInput, RepeatEditor, toasts, `icons.ts`); `AppShell.vue` header, menu, demo bar, page switch.
- `app/` notes: reka-ui marks state with `data-state` (mapped in `style.css`). After `npx shadcn-vue add`: make sure it added no color variables or `@theme` lines, and replace any Tailwind palette class with a role.
- `app/` checks: `npx vue-tsc -b` and `npm run build` must pass (run inside `app/`). Browser checks: puppeteer-core with the local Chrome, from a temporary folder (screenshots of tiles, popovers, phone width 390 px). If the dev server shows errors after packages change, delete `node_modules/.vite` and restart it.
- `../v1-simple-html`: the old app. Never change it; never commit the Excel template or the backup named `(4)`.

## How to work with the owner
- The owner writes in Polish; reply in Polish. This file stays in English.
- She is a designer, not a developer: explain in plain words, with a short table or example; say which tool does what.
- Ask one question at a time (AskUserQuestion), with a preview when choosing a layout.
- If a request conflicts with the agreed model or an earlier decision, say so and ask before building.
- If a source she gives can't be seen, open it in a browser or ask. Never continue on guesses.
- After a change: a quick browser check matched to the size of the change; full checks at the end of a step or when saving, deleting or demo/own-data logic changes. Record decisions here.
- Short report after each step, then wait for approval. Never ask for passwords; guide service setup click by click.
