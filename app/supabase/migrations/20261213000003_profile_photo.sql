-- Home budget planner v2: the profile photo on the server (step 12 part 1, see PLAN.md › "Step 12 decisions").
-- Run once in the Supabase dashboard › SQL Editor (paste all, Run), after 20261207000001 and 20261207000002.
--
-- What it does:
--   profiles.photo            the person's own photo: a small square JPEG (160 px, about 10 KB) as text (a data URL);
--                             empty = no own photo. Guarded by the step-8 rules (only the person sees it) and removed
--                             with the account by the 30-day trash.
--   profiles.no_google_photo  "Remove photo" was used: show the person icon, not the Google account's photo.
-- The person may change both (the app saves them from Settings › Profile).

alter table public.profiles
  add column photo text check (photo is null or (photo like 'data:image/jpeg;base64,%' and length(photo) <= 200000)),
  add column no_google_photo boolean not null default false;

grant update (photo, no_google_photo) on public.profiles to authenticated;
