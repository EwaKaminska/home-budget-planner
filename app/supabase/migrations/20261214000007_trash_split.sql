-- Home budget planner v2: the daily trash job in two checkable parts, and no emails to test addresses
-- (step 13 part 3). Run once in the SQL Editor, after 20261214000006_trash_emails.sql.
--  - private.trash_purge(): removes for good the accounts due (removal day today or earlier, warned >= 20 h ago);
--  - private.trash_warn(): warns, once, the accounts removed tomorrow (or later, if a warning was missed);
--  - private.trash_daily(): both, only in the run that is 23:59 in Warsaw (unchanged schedule);
--  - no email to addresses at example.com (a reserved domain that never takes mail: the test accounts),
--    so the automatic checks that delete and restore test accounts send nothing (a bounce harms the sender).

create or replace function private.trash_purge() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from auth.users u
  using public.profiles p
  where p.id = u.id and p.deleted_at is not null
    and private.removal_day(p.deleted_at) <= (now() at time zone 'Europe/Warsaw')::date
    and p.deletion_warned_at <= now() - interval '20 hours';
  get diagnostics n = row_count;
  return n; -- how many accounts were removed
end $$;
revoke execute on function private.trash_purge() from public, anon, authenticated;

create or replace function private.trash_warn() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in
    select p.id from public.profiles p
    where p.deleted_at is not null and p.deletion_warned_at is null
      and private.removal_day(p.deleted_at) <= (now() at time zone 'Europe/Warsaw')::date + 1
  loop
    perform private.send_trash_email(r.id, 'account-removed-tomorrow');
    update public.profiles set deletion_warned_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n; -- how many accounts were warned
end $$;
revoke execute on function private.trash_warn() from public, anon, authenticated;

create or replace function private.trash_daily() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if extract(hour from now() at time zone 'Europe/Warsaw') <> 23 then return 0; end if;
  n := private.trash_purge();
  perform private.trash_warn();
  return n;
end $$;
revoke execute on function private.trash_daily() from public, anon, authenticated;

-- the sending function: the same as before, plus no email to example.com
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
  if lower(p.email) like '%@example.com' then return null; end if; -- test accounts: never sent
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
