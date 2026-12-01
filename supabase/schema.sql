-- SEND IT! database. One file, safe to run again.
-- Nothing is readable or writable directly: every table has row level security on and no policies.
-- The site talks to the functions at the bottom, which decide what each caller may see and do.

create extension if not exists pgcrypto;

create table if not exists projects (
  id text primary key default 'p' || substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  title text not null check (char_length(title) between 2 and 70),
  blurb text not null check (char_length(blurb) between 1 and 400),
  detail text not null default '',
  by_name text not null check (char_length(by_name) between 1 and 40),
  reach text not null check (char_length(reach) between 1 and 80),      -- private: stewards only
  unit text not null check (char_length(unit) between 1 and 40),
  goal int not null check (goal between 2 and 5000),
  until date not null,
  icon text not null default 'wave',
  icon_wish text not null default '' check (char_length(icon_wish) <= 80),
  color text not null default 'kelp',
  ways text[] not null default '{}',
  way_custom text not null default '' check (char_length(way_custom) <= 40),
  hints jsonb not null default '{}',
  photo text not null default '',
  share boolean not null default true,                                  -- ok to list in the neighborhood commons
  status text not null default 'pending' check (status in ('pending', 'open', 'passed')),
  live boolean not null default false,
  manage_token uuid not null default gen_random_uuid(),                 -- private: the floater's key to their own project
  created_at timestamptz not null default now(),
  opened_at timestamptz
);

create table if not exists backings (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references projects (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  reach text not null check (char_length(reach) between 1 and 80),      -- private: the floater and stewards
  pledge int not null default 0 check (pledge between 0 and 10000),
  ways text[] not null default '{}',
  note text not null default '' check (char_length(note) <= 300),
  token uuid not null default gen_random_uuid(),                        -- private: lets a backer take their name off
  created_at timestamptz not null default now()
);
create index if not exists backings_project on backings (project_id);

create table if not exists stewards (email text primary key);

-- Added after launch: nice addresses, and the notes that go out by email.
alter table projects add column if not exists slug text unique;                 -- the address: sendit.example/bread
alter table projects add column if not exists email text not null default '';   -- private: the floater's email, when they gave one
alter table projects add column if not exists sent_at timestamptz;              -- the moment it reached its number
alter table backings add column if not exists email text not null default '';   -- private: for the "it's going" note

-- How a project counts. threshold: all or nothing, it needs `goal` by `until`.
-- any: the floater will do it with whoever signs up, even one. Either can have a cap, and a waitlist past it.
alter table projects add column if not exists mode text not null default 'threshold';
alter table projects add column if not exists cap int;
alter table projects add column if not exists waitlist boolean not null default false;
alter table backings add column if not exists waitlisted boolean not null default false;
alter table backings add column if not exists demo boolean not null default false;      -- a sample backer (see demo.sql)
alter table projects drop constraint if exists projects_goal_check;
alter table projects add constraint projects_goal_check check (goal between 1 and 5000);
alter table projects drop constraint if exists projects_mode_check;
alter table projects add constraint projects_mode_check check (mode in ('threshold', 'any'));
alter table projects drop constraint if exists projects_cap_check;
alter table projects add constraint projects_cap_check check (cap is null or (cap between 1 and 5000 and cap >= goal));

-- Neighbors who asked to hear when something new is floated. Opt in only; one click out.
create table if not exists subscribers (
  email text primary key,
  name text not null default '',
  token uuid not null default gen_random_uuid(),
  via text not null default '',
  created_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);

-- Notes waiting to go out. The send-notes function works through these.
create table if not exists outbox (
  id bigint generated always as identity primary key,
  kind text not null,
  project_id text references projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  result text
);

alter table projects enable row level security;
alter table backings enable row level security;
alter table stewards enable row level security;
alter table subscribers enable row level security;
alter table outbox enable row level security;

create or replace function looks_like_email(t text) returns boolean language sql immutable as $$ select t ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' $$;

-- A short address from a title: "Surf lessons for grown-ups" becomes surf-lessons-for-grown-ups, made unique.
create or replace function make_slug(title text) returns text
language plpgsql security definer set search_path = public as $$
declare base text := trim(both '-' from left(regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g'), 40)); s text; n int := 1;
begin
  if base = '' or base = any (array['float','gift','dreams','plans','meta','api','p','unsubscribe','steward','about','contact','privacy','terms','mine','og','index','fonts']) then base := 'project-' || base; end if;
  s := base;
  while exists (select 1 from projects where slug = s) loop n := n + 1; s := base || '-' || n; end loop;
  return s;
end $$;
revoke execute on function make_slug(text) from public, anon, authenticated;
update projects set slug = id where slug is null and id in ('bread','surf','doctor','concert','ocean');
update projects set slug = make_slug(title) where slug is null;
update projects set email = lower(reach) where email = '' and looks_like_email(reach);

-- What anyone may see of a project. Never reach, never the manage token.
create or replace function project_public(p projects) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'title', p.title, 'blurb', p.blurb, 'detail', p.detail, 'by', p.by_name,
    'unit', p.unit, 'goal', p.goal, 'until', p.until, 'icon', p.icon, 'color', p.color,
    'ways', p.ways, 'wayCustom', p.way_custom, 'hints', p.hints, 'photo', p.photo,
    'share', p.share, 'live', p.live, 'pending', p.status = 'pending', 'opened_at', p.opened_at,
    'mode', p.mode, 'cap', p.cap, 'waitlist', p.waitlist,
    'count', (select count(*) from backings b where b.project_id = p.id and not b.waitlisted),
    'waiting', (select count(*) from backings b where b.project_id = p.id and b.waitlisted),
    'samples', (select count(*) from backings b where b.project_id = p.id and b.demo))
$$;

create or replace function is_steward() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from stewards s where s.email = lower(coalesce(auth.jwt() ->> 'email', '')))
$$;

-- The board: every project a steward has put up.
create or replace function board() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(project_public(p) order by p.goal, p.opened_at), '[]'::jsonb) from projects p where p.status = 'open'
$$;

-- A neighbor floats a project. It waits for a steward. Returns the id and the floater's private key.
create or replace function float_project(payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r projects;
  icons text[] := array['wave','bread','heart','music','ring','sun','book','bike','sprout','cup','kite','tools','spark'];
  colors text[] := array['kelp','sun','poppy','ink','rose'];
  wanted text[] := array(select jsonb_array_elements_text(coalesce(payload -> 'ways', '[]'::jsonb)));
  photo text := coalesce(payload ->> 'photo', '');
  kind text := case when payload ->> 'mode' = 'any' then 'any' else 'threshold' end;
  need int := case when payload ->> 'mode' = 'any' then 1 else (payload ->> 'goal')::int end;
  most int := nullif(payload ->> 'cap', '')::int;
begin
  if (select count(*) from projects where status = 'pending' and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'The board is busy. Try again in a little while.';
  end if;
  if not (wanted <@ array['ticket','money','help','gear','word']) then raise exception 'Unknown way in.'; end if;
  if photo <> '' and photo !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/photos/[a-z0-9-]+\.jpg$' then
    raise exception 'Photo must be uploaded here.';
  end if;
  if (payload ->> 'until')::date < current_date or (payload ->> 'until')::date > current_date + 125 then
    raise exception 'Pick a day to count by within the next four months.';
  end if;
  if kind = 'threshold' and (need is null or need < 2) then raise exception 'Pick a number of neighbors, 2 or more.'; end if;
  if most is not null and most < need then raise exception 'The cap has to be at least the number you need.'; end if;
  insert into projects (mode, cap, waitlist, slug, email, title, blurb, detail, by_name, reach, unit, goal, until, icon, icon_wish, color, ways, way_custom, photo, share)
  values (
    kind, most, most is not null and coalesce((payload ->> 'waitlist')::boolean, false),
    make_slug(payload ->> 'title'), case when looks_like_email(trim(payload ->> 'reach')) then lower(trim(payload ->> 'reach')) else '' end,
    trim(payload ->> 'title'), trim(payload ->> 'blurb'), trim(payload ->> 'blurb'), trim(payload ->> 'by'), trim(payload ->> 'reach'),
    trim(payload ->> 'unit'), need, (payload ->> 'until')::date,
    case when payload ->> 'icon' = any (icons) then payload ->> 'icon' else 'wave' end,
    coalesce(trim(payload ->> 'iconWish'), ''),
    colors[1 + ((select count(*) from projects) % 5)::int],
    wanted, coalesce(trim(payload ->> 'wayCustom'), ''), photo, coalesce((payload ->> 'share')::boolean, true))
  returning * into r;
  return jsonb_build_object('id', r.id, 'slug', r.slug, 'key', r.manage_token);
end $$;

-- A neighbor counts themselves in. Returns a private token so they can take their name off later.
-- p_subscribe is their yes to hearing about new projects. Crossing the number queues the "it's going" notes, once.
drop function if exists back_project(text, text, text, int, text[], text);
create or replace function back_project(p_id text, p_name text, p_reach text, p_pledge int default 0, p_ways text[] default '{}', p_note text default '', p_email text default '', p_subscribe boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p projects; b backings; n int; wait boolean := false;
  mail text := lower(trim(coalesce(nullif(trim(p_email), ''), case when looks_like_email(trim(p_reach)) then trim(p_reach) else '' end)));
begin
  select * into p from projects where id = p_id and status = 'open';
  if not found then raise exception 'That project is not on the board.'; end if;
  select count(*) into n from backings where project_id = p_id and not waitlisted;
  if n < p.goal and p.until < current_date then raise exception 'That project ran out of time.'; end if;
  if p.cap is not null and n >= p.cap then
    if not p.waitlist then raise exception 'This one is full.'; end if;
    wait := true;
  end if;
  if (select count(*) from backings where project_id = p_id and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'The board is busy. Try again in a little while.';
  end if;
  if exists (select 1 from backings where project_id = p_id and lower(reach) = lower(trim(p_reach))) then
    raise exception 'You are already in on this one.';
  end if;
  if mail <> '' and not looks_like_email(mail) then raise exception 'That email does not look right.'; end if;
  if p_subscribe and mail = '' then raise exception 'Add your email to hear about new projects.'; end if;
  insert into backings (project_id, name, reach, email, pledge, ways, note, waitlisted)
  values (p_id, trim(p_name), trim(p_reach), mail, greatest(0, coalesce(p_pledge, 0)), coalesce(p_ways, '{}'), coalesce(trim(p_note), ''), wait)
  returning * into b;
  if p_subscribe then
    insert into subscribers (email, name, via) values (mail, trim(p_name), p_id)
    on conflict (email) do update set unsubscribed_at = null;
  end if;
  select count(*) into n from backings where project_id = p_id and not waitlisted;
  -- Only an all-or-nothing project has a moment where it "goes".
  if p.mode = 'threshold' and n >= p.goal and p.sent_at is null then
    update projects set sent_at = now() where id = p_id;
    insert into outbox (kind, project_id) values ('sent', p_id);
  end if;
  return jsonb_build_object('token', b.token, 'count', n, 'waitlisted', wait);
end $$;

-- One click out of the list. The token comes from the link at the bottom of every note.
create or replace function unsubscribe(p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update subscribers set unsubscribed_at = now() where token = p_token and unsubscribed_at is null;
  return found;
end $$;

create or replace function unback(p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare gone backings; p projects;
begin
  delete from backings where token = p_token returning * into gone;
  if not found then return false; end if;
  -- A spot opened: the neighbor who has waited longest gets it.
  select * into p from projects where id = gone.project_id;
  if not gone.waitlisted and p.cap is not null and (select count(*) from backings where project_id = p.id and not waitlisted) < p.cap then
    update backings set waitlisted = false where id = (select id from backings where project_id = p.id and waitlisted order by created_at limit 1);
  end if;
  return true;
end $$;

-- Who is in, for the people allowed to know.
create or replace function backers_of(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'reach', b.reach, 'email', b.email, 'pledge', b.pledge, 'ways', b.ways, 'note', b.note, 'at', b.created_at, 'waitlisted', b.waitlisted)
    order by b.waitlisted, b.created_at), '[]'::jsonb) from backings b where b.project_id = p_id
$$;
revoke execute on function backers_of(text) from public, anon, authenticated;

-- A floater's own projects, by the private keys their browser kept. Includes who is in.
create or replace function mine(keys uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(project_public(p) || jsonb_build_object('passed', p.status = 'passed', 'iconWish', p.icon_wish, 'key', p.manage_token, 'backers', backers_of(p.id))
    order by p.created_at desc), '[]'::jsonb)
  from projects p where p.manage_token = any (keys)
$$;

-- The steward's desk: everything, including how to reach people.
create or replace function steward_desk() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_steward() then raise exception 'Stewards only.'; end if;
  return (select coalesce(jsonb_agg(project_public(p) || jsonb_build_object('status', p.status, 'reach', p.reach, 'iconWish', p.icon_wish, 'backers', backers_of(p.id))
    order by p.created_at desc), '[]'::jsonb) from projects p where p.status <> 'passed');
end $$;

create or replace function steward_set(p_id text, action text, value text default '') returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not is_steward() then raise exception 'Stewards only.'; end if;
  if action = 'approve' then
    update projects set status = 'open', opened_at = now() where id = p_id and status = 'pending';
    -- Tell the floater it is up, with their private link to who is in.
    if found then insert into outbox (kind, project_id) values ('approved', p_id); return true; end if;
    return false;
  elsif action = 'pass' then update projects set status = 'passed' where id = p_id;
  elsif action = 'live' then update projects set live = true where id = p_id;
  elsif action = 'icon' then update projects set icon = value, icon_wish = '' where id = p_id;
  else raise exception 'Unknown action.'; end if;
  return found;
end $$;

revoke execute on function project_public(projects) from public, anon, authenticated;
grant execute on function board(), float_project(jsonb), back_project(text, text, text, int, text[], text, text, boolean), unsubscribe(uuid), unback(uuid), mine(uuid[]), is_steward(), steward_desk(), steward_set(text, text, text) to anon, authenticated;

-- Photos: a public bucket. Anyone may add a small JPEG; nobody may change or remove one from the browser.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 600000, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 600000, allowed_mime_types = array['image/jpeg'];
drop policy if exists "anyone can add a photo" on storage.objects;
create policy "anyone can add a photo" on storage.objects for insert to anon, authenticated with check (bucket_id = 'photos');

-- The contact page. A message waits in the outbox and send-notes mails it to the steward.
alter table outbox add column if not exists payload jsonb;
create or replace function contact(p_name text, p_reach text, p_message text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if char_length(trim(coalesce(p_name, ''))) = 0 or char_length(trim(coalesce(p_reach, ''))) = 0 or char_length(trim(coalesce(p_message, ''))) = 0 then
    raise exception 'Your name, how to reach you, and a few words.';
  end if;
  if (select count(*) from outbox where kind = 'contact' and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'Lots of messages just now. Try again in a little while.';
  end if;
  insert into outbox (kind, payload) values ('contact', jsonb_build_object('name', left(trim(p_name), 60), 'reach', left(trim(p_reach), 80), 'message', left(trim(p_message), 2000)));
  return true;
end $$;
grant execute on function contact(text, text, text) to anon, authenticated;

-- Every five minutes, nudge the send-notes function to work through the outbox.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname = 'send-notes';
select cron.schedule('send-notes', '*/5 * * * *', $$
  select net.http_post(url := 'https://wrgjzsuqtznepddhtrhs.supabase.co/functions/v1/send-notes', headers := '{"content-type":"application/json"}'::jsonb, body := '{}'::jsonb)
  where exists (select 1 from outbox where done_at is null)
$$);
