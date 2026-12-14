-- Home budget planner v2: the two account-deletion emails and removal for good at 23:59 Polish time
-- (step 13 part 3, see PLAN.md › "Step 13 decisions"). Run once in the SQL Editor.
--  - "Your account has been deleted": sent right after Delete account (when profiles.deleted_at is set).
--  - "Your account will be removed tomorrow": sent on day D+29 at 23:59 (Warsaw), once.
--  - Removal for good: day D+30 at 23:59 (Warsaw), D = the day of Delete account (owner, 14 Dec 2026).
-- Emails go through Resend's API (pg_net) with the key in Vault (`resend_api_key`), in the account's language.
-- The texts come from app/supabase/emails/account-*.html (app/scripts/make-emails.py); after a text change,
-- update private.email_texts (see the README there).

create extension if not exists pg_net;

-- ---------------------------------------------------------------- texts
create table if not exists private.email_texts (
  name    text not null,
  lang    text not null check (lang in ('pl', 'en')),
  subject text not null,
  html    text not null,
  primary key (name, lang)
);
revoke all on private.email_texts from public, anon, authenticated;

insert into private.email_texts (name, lang, subject, html) values
  ('account-deleted', 'en', $t$Your Home Budget Planner account has been deleted$t$, $t$<div lang="en" style="background:#faf5f7;padding:32px 16px;font-family:Inter,Arial,Helvetica,sans-serif;color:#2a2526;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #ddd7d9;border-radius:8px;padding:32px;">
    <p style="margin:0 0 24px;font-size:14px;font-weight:600;color:#9a4f74;">Home Budget Planner</p>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;">Your account has been deleted</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">Hi {{name}}, you deleted your Home Budget Planner account. Your data are hidden now and will be removed for good on <strong>{{date}}</strong>.</p>
    <div style="margin:0 0 24px;background:#fef3f8;border-left:4px solid #9a4f74;border-radius:4px;padding:16px;">
      <p style="margin:0 0 8px;font-size:15px;line-height:1.4;font-weight:600;">Changed your mind?</p>
      <p style="margin:0;font-size:14px;line-height:1.5;">Log in before {{date}} and click <strong>Restore my account</strong>. Everything comes back as it was.</p>
    </div>
    <p style="margin:0 0 24px;"><a href="{{loginUrl}}" style="display:inline-block;background:#9a4f74;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:6px;">Log in to restore</a></p>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#72696c;">If you didn't delete your account, log in now, restore it and change your password in Settings › Profile.</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#72696c;">Questions? Write to <a href="mailto:hello@digitalstory.pl" style="color:#72696c;">hello@digitalstory.pl</a>.</p>
  </div>
</div>
$t$),
  ('account-deleted', 'pl', $t$Twoje konto w Home Budget Planner zostało usunięte$t$, $t$<div lang="pl" style="background:#faf5f7;padding:32px 16px;font-family:Inter,Arial,Helvetica,sans-serif;color:#2a2526;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #ddd7d9;border-radius:8px;padding:32px;">
    <p style="margin:0 0 24px;font-size:14px;font-weight:600;color:#9a4f74;">Home Budget Planner</p>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;">Twoje konto zostało usunięte</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">Cześć {{name}}, Twoje konto w Home Budget Planner zostało usunięte. Dane są teraz ukryte i znikną na zawsze <strong>{{date}}</strong>.</p>
    <div style="margin:0 0 24px;background:#fef3f8;border-left:4px solid #9a4f74;border-radius:4px;padding:16px;">
      <p style="margin:0 0 8px;font-size:15px;line-height:1.4;font-weight:600;">Zmiana decyzji?</p>
      <p style="margin:0;font-size:14px;line-height:1.5;">Zaloguj się przed {{date}} i kliknij <strong>Przywróć moje konto</strong>. Wszystko wróci tak, jak było.</p>
    </div>
    <p style="margin:0 0 24px;"><a href="{{loginUrl}}" style="display:inline-block;background:#9a4f74;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:6px;">Zaloguj się i przywróć</a></p>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#72696c;">Jeśli to nie Ty usuwasz konto, zaloguj się teraz, przywróć je i zmień hasło w Ustawienia › Profil.</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#72696c;">Pytania? Napisz na <a href="mailto:hello@digitalstory.pl" style="color:#72696c;">hello@digitalstory.pl</a>.</p>
  </div>
</div>
$t$),
  ('account-removed-tomorrow', 'en', $t$Your Home Budget Planner account will be removed tomorrow$t$, $t$<div lang="en" style="background:#faf5f7;padding:32px 16px;font-family:Inter,Arial,Helvetica,sans-serif;color:#2a2526;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #ddd7d9;border-radius:8px;padding:32px;">
    <p style="margin:0 0 24px;font-size:14px;font-weight:600;color:#9a4f74;">Home Budget Planner</p>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;">Your account will be removed tomorrow</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">Hi {{name}}, 29 days ago you deleted your Home Budget Planner account. On <strong>{{date}}</strong> it will be removed for good, with all your data. After that it can't be restored.</p>
    <div style="margin:0 0 24px;background:#fef3f8;border-left:4px solid #9a4f74;border-radius:4px;padding:16px;">
      <p style="margin:0 0 8px;font-size:15px;line-height:1.4;font-weight:600;">You have 24 hours to restore it</p>
      <p style="margin:0;font-size:14px;line-height:1.5;">Log in and click <strong>Restore my account</strong>. If you want it gone, you don't need to do anything.</p>
    </div>
    <p style="margin:0 0 24px;"><a href="{{loginUrl}}" style="display:inline-block;background:#9a4f74;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:6px;">Log in to restore</a></p>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#72696c;">You get this email because the account was deleted from Settings › Profile.</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#72696c;">Questions? Write to <a href="mailto:hello@digitalstory.pl" style="color:#72696c;">hello@digitalstory.pl</a>.</p>
  </div>
</div>
$t$),
  ('account-removed-tomorrow', 'pl', $t$Jutro Twoje konto w Home Budget Planner zostanie usunięte$t$, $t$<div lang="pl" style="background:#faf5f7;padding:32px 16px;font-family:Inter,Arial,Helvetica,sans-serif;color:#2a2526;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #ddd7d9;border-radius:8px;padding:32px;">
    <p style="margin:0 0 24px;font-size:14px;font-weight:600;color:#9a4f74;">Home Budget Planner</p>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;">Jutro Twoje konto zostanie usunięte</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">Cześć {{name}}, 29 dni temu Twoje konto w Home Budget Planner zostało usunięte. <strong>{{date}}</strong> zostanie usunięte na zawsze, razem ze wszystkimi danymi. Potem nie da się go przywrócić.</p>
    <div style="margin:0 0 24px;background:#fef3f8;border-left:4px solid #9a4f74;border-radius:4px;padding:16px;">
      <p style="margin:0 0 8px;font-size:15px;line-height:1.4;font-weight:600;">Masz 24 godziny, żeby je przywrócić</p>
      <p style="margin:0;font-size:14px;line-height:1.5;">Zaloguj się i kliknij <strong>Przywróć moje konto</strong>. Jeśli chcesz, żeby zniknęło, nic nie musisz robić.</p>
    </div>
    <p style="margin:0 0 24px;"><a href="{{loginUrl}}" style="display:inline-block;background:#9a4f74;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:6px;">Zaloguj się i przywróć</a></p>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#72696c;">Ta wiadomość przychodzi, bo konto zostało usunięte w Ustawienia › Profil.</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#72696c;">Pytania? Napisz na <a href="mailto:hello@digitalstory.pl" style="color:#72696c;">hello@digitalstory.pl</a>.</p>
  </div>
</div>
$t$)
on conflict (name, lang) do update set subject = excluded.subject, html = excluded.html;

-- ---------------------------------------------------------------- the warning is sent once
alter table public.profiles add column if not exists deletion_warned_at timestamptz;

-- Restore (deleted_at cleared) forgets the warning, so a later delete warns again.
create or replace function private.profile_warned_reset() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.deleted_at is null then new.deletion_warned_at := null; end if;
  return new;
end $$;
drop trigger if exists profiles_warned_reset on public.profiles;
create trigger profiles_warned_reset before update on public.profiles
  for each row execute function private.profile_warned_reset();

-- ---------------------------------------------------------------- dates
-- The day the account is removed for good: the Warsaw day of Delete account + 30.
create or replace function private.removal_day(deleted timestamptz) returns date
language sql stable set search_path = '' as $$
  select (deleted at time zone 'Europe/Warsaw')::date + 30
$$;

-- "31 grudnia 2026" / "31 December 2026"
create or replace function private.date_text(d date, lang text) returns text
language sql stable set search_path = '' as $$
  select extract(day from d)::int || ' ' ||
    (case when lang = 'pl'
      then (array['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'])
      else (array['January','February','March','April','May','June','July','August','September','October','November','December'])
    end)[extract(month from d)::int] || ' ' || extract(year from d)::int
$$;

-- ---------------------------------------------------------------- sending
-- Sends one of the two emails to the account's address, in its language. Returns the pg_net request id
-- (its answer is in net._http_response for a few hours), or null when there is nothing to send.
create or replace function private.send_trash_email(account uuid, email_name text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  p record;
  t record;
  key text;
  who text;
  body text;
begin
  select pr.name, pr.language, pr.deleted_at, u.email into p
  from public.profiles pr join auth.users u on u.id = pr.id
  where pr.id = account;
  if not found or p.deleted_at is null or p.email is null then return null; end if;
  select et.subject, et.html into t from private.email_texts et where et.name = email_name and et.lang = p.language;
  if not found then
    raise warning 'Deletion email % not sent: no text', email_name;
    return null;
  end if;
  select ds.decrypted_secret into key from vault.decrypted_secrets ds where ds.name = 'resend_api_key';
  if key is null then
    raise warning 'Deletion email % not sent: no key resend_api_key in Vault', email_name;
    return null;
  end if;
  -- the name as the app shows it (the part of the email before @ when empty), safe inside HTML
  who := coalesce(nullif(trim(p.name), ''), split_part(p.email, '@', 1));
  who := replace(replace(replace(who, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
  body := replace(replace(replace(t.html,
    '{{name}}', who),
    '{{date}}', private.date_text(private.removal_day(p.deleted_at), p.language)),
    '{{loginUrl}}', 'https://budget.digitalstory.pl/login');
  return net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', 'Home Budget Planner <no-reply@budget.digitalstory.pl>',
      'to', jsonb_build_array(p.email),
      'subject', t.subject,
      'html', body)
  );
end $$;
revoke execute on function private.send_trash_email(uuid, text) from public, anon, authenticated;

-- "Your account has been deleted": right after Delete account (the app sets deleted_at).
create or replace function private.profile_deleted_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    perform private.send_trash_email(new.id, 'account-deleted');
  end if;
  return null;
end $$;
drop trigger if exists profiles_deleted_email on public.profiles;
create trigger profiles_deleted_email after update of deleted_at on public.profiles
  for each row execute function private.profile_deleted_email();

-- ---------------------------------------------------------------- the daily job at 23:59 Warsaw
-- Runs at 21:59 and 22:59 UTC and acts only in the run that is 23:59 in Warsaw (winter and summer time).
--  1. removes for good the accounts whose removal day is today or earlier and that were warned at least
--     20 hours ago (an account whose warning was missed gets it now and is removed the next night);
--  2. warns, once, the accounts removed tomorrow (or later, if a warning was missed).
create or replace function private.trash_daily() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Warsaw')::date;
  r record;
  n integer;
begin
  if extract(hour from now() at time zone 'Europe/Warsaw') <> 23 then return 0; end if;
  delete from auth.users u
  using public.profiles p
  where p.id = u.id and p.deleted_at is not null
    and private.removal_day(p.deleted_at) <= today
    and p.deletion_warned_at <= now() - interval '20 hours';
  get diagnostics n = row_count;
  for r in
    select p.id from public.profiles p
    where p.deleted_at is not null and p.deletion_warned_at is null
      and private.removal_day(p.deleted_at) <= today + 1
  loop
    perform private.send_trash_email(r.id, 'account-removed-tomorrow');
    update public.profiles set deletion_warned_at = now() where id = r.id;
  end loop;
  return n; -- how many accounts were removed
end $$;
revoke execute on function private.trash_daily() from public, anon, authenticated;

-- the step-8 job (03:15 UTC, 30 x 24 hours) is replaced
select cron.unschedule('purge-deleted-accounts') where exists (select 1 from cron.job where jobname = 'purge-deleted-accounts');
drop function if exists private.purge_deleted_accounts();
select cron.schedule('trash-daily', '59 21,22 * * *', 'select private.trash_daily()');
