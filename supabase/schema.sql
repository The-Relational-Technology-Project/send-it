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

alter table projects enable row level security;
alter table backings enable row level security;
alter table stewards enable row level security;

-- What anyone may see of a project. Never reach, never the manage token.
create or replace function project_public(p projects) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'title', p.title, 'blurb', p.blurb, 'detail', p.detail, 'by', p.by_name,
    'unit', p.unit, 'goal', p.goal, 'until', p.until, 'icon', p.icon, 'color', p.color,
    'ways', p.ways, 'wayCustom', p.way_custom, 'hints', p.hints, 'photo', p.photo,
    'share', p.share, 'live', p.live, 'pending', p.status = 'pending', 'opened_at', p.opened_at,
    'count', (select count(*) from backings b where b.project_id = p.id))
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
  insert into projects (title, blurb, detail, by_name, reach, unit, goal, until, icon, icon_wish, color, ways, way_custom, photo, share)
  values (
    trim(payload ->> 'title'), trim(payload ->> 'blurb'), trim(payload ->> 'blurb'), trim(payload ->> 'by'), trim(payload ->> 'reach'),
    trim(payload ->> 'unit'), (payload ->> 'goal')::int, (payload ->> 'until')::date,
    case when payload ->> 'icon' = any (icons) then payload ->> 'icon' else 'wave' end,
    coalesce(trim(payload ->> 'iconWish'), ''),
    colors[1 + ((select count(*) from projects) % 5)::int],
    wanted, coalesce(trim(payload ->> 'wayCustom'), ''), photo, coalesce((payload ->> 'share')::boolean, true))
  returning * into r;
  return jsonb_build_object('id', r.id, 'key', r.manage_token);
end $$;

-- A neighbor counts themselves in. Returns a private token so they can take their name off later.
create or replace function back_project(p_id text, p_name text, p_reach text, p_pledge int default 0, p_ways text[] default '{}', p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare p projects; b backings;
begin
  select * into p from projects where id = p_id and status = 'open';
  if not found then raise exception 'That project is not on the board.'; end if;
  if (select count(*) from backings where project_id = p_id) < p.goal and p.until < current_date then
    raise exception 'That project ran out of time.';
  end if;
  if (select count(*) from backings where project_id = p_id and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'The board is busy. Try again in a little while.';
  end if;
  if exists (select 1 from backings where project_id = p_id and lower(reach) = lower(trim(p_reach))) then
    raise exception 'You are already in on this one.';
  end if;
  insert into backings (project_id, name, reach, pledge, ways, note)
  values (p_id, trim(p_name), trim(p_reach), greatest(0, coalesce(p_pledge, 0)), coalesce(p_ways, '{}'), coalesce(trim(p_note), ''))
  returning * into b;
  return jsonb_build_object('token', b.token, 'count', (select count(*) from backings where project_id = p_id));
end $$;

create or replace function unback(p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from backings where token = p_token;
  return found;
end $$;

-- Who is in, for the people allowed to know.
create or replace function backers_of(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'reach', b.reach, 'pledge', b.pledge, 'ways', b.ways, 'note', b.note, 'at', b.created_at)
    order by b.created_at), '[]'::jsonb) from backings b where b.project_id = p_id
$$;
revoke execute on function backers_of(text) from public, anon, authenticated;

-- A floater's own projects, by the private keys their browser kept. Includes who is in.
create or replace function mine(keys uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(project_public(p) || jsonb_build_object('passed', p.status = 'passed', 'iconWish', p.icon_wish, 'backers', backers_of(p.id))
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
  if action = 'approve' then update projects set status = 'open', opened_at = now() where id = p_id and status = 'pending';
  elsif action = 'pass' then update projects set status = 'passed' where id = p_id;
  elsif action = 'live' then update projects set live = true where id = p_id;
  elsif action = 'icon' then update projects set icon = value, icon_wish = '' where id = p_id;
  else raise exception 'Unknown action.'; end if;
  return found;
end $$;

revoke execute on function project_public(projects) from public, anon, authenticated;
grant execute on function board(), float_project(jsonb), back_project(text, text, text, int, text[], text), unback(uuid), mine(uuid[]), is_steward(), steward_desk(), steward_set(text, text, text) to anon, authenticated;

-- Photos: a public bucket. Anyone may add a small JPEG; nobody may change or remove one from the browser.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 600000, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 600000, allowed_mime_types = array['image/jpeg'];
drop policy if exists "anyone can add a photo" on storage.objects;
create policy "anyone can add a photo" on storage.objects for insert to anon, authenticated with check (bucket_id = 'photos');
