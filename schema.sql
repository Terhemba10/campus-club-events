-- Campus Club Events: run once on an empty Supabase project.

create table public.clubs (
  id            bigint generated always as identity primary key,
  name          text not null unique check (btrim(name) <> ''),
  category      text not null check (btrim(category) <> ''),
  contact_email text not null check (contact_email like '%_@_%')
);

create table public.events (
  id         bigint generated always as identity (start with 101) primary key,
  club_id    bigint not null references public.clubs(id) on delete restrict,
  title      text not null check (btrim(title) <> ''),
  event_date date not null,
  location   text not null check (btrim(location) <> ''),
  capacity   integer not null check (capacity > 0)
);

create table public.rsvps (
  id            bigint generated always as identity (start with 1001) primary key,
  event_id      bigint not null references public.events(id) on delete cascade,
  student_name  text not null check (btrim(student_name) <> ''),
  student_email text not null check (student_email like '%_@_%'),
  created_at    timestamptz not null default now()
);

create index events_club_id_idx on public.events (club_id);
-- One RSVP per student per event; capital letters don't get round it.
create unique index rsvps_one_per_student on public.rsvps (event_id, lower(student_email));

-- Refuse an RSVP once an event is full. The row lock stops two people taking the last seat.
create function public.enforce_capacity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare seats integer;
begin
  select capacity into seats from public.events where id = new.event_id for update;
  if (select count(*) from public.rsvps where event_id = new.event_id) >= seats then
    raise exception 'Event is full (capacity %)', seats using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_capacity() from public, anon, authenticated;

create trigger rsvps_capacity before insert on public.rsvps
  for each row execute function public.enforce_capacity();

-- Access for the browser (publishable key). No logins, so anyone with the link can do these.
alter table public.clubs  enable row level security;
alter table public.events enable row level security;
alter table public.rsvps  enable row level security;

revoke all on public.clubs, public.events, public.rsvps from anon, authenticated;
grant select, delete on public.clubs, public.events, public.rsvps to anon;
grant insert (name, category, contact_email), update (name) on public.clubs to anon;
grant insert (club_id, title, event_date, location, capacity) on public.events to anon;
grant insert (event_id, student_name, student_email) on public.rsvps to anon;

create policy clubs_read    on public.clubs  for select to anon using (true);
create policy clubs_add     on public.clubs  for insert to anon with check (true);
create policy clubs_rename  on public.clubs  for update to anon using (true) with check (true);
create policy clubs_remove  on public.clubs  for delete to anon using (true);
create policy events_read   on public.events for select to anon using (true);
create policy events_add    on public.events for insert to anon with check (true);
create policy events_remove on public.events for delete to anon using (true);
create policy rsvps_read    on public.rsvps  for select to anon using (true);
create policy rsvps_add     on public.rsvps  for insert to anon with check (true);
create policy rsvps_remove  on public.rsvps  for delete to anon using (true);

-- Made-up demo data (ids come out as 1-3, 101-103, 1001-1003).
insert into public.clubs (name, category, contact_email) values
  ('Outdoor Adventure Club', 'Recreation', 'outdoors@campus.edu'),
  ('Campus Film Society', 'Arts', 'film@campus.edu'),
  ('Robotics Builders', 'Engineering', 'robotics@campus.edu');
insert into public.events (club_id, title, event_date, location, capacity) values
  (1, 'Sunset Ridge Hike', '2026-12-05', 'North Trailhead', 25),
  (2, 'Sci-Fi Short Film Night', '2026-12-08', 'Student Union Room 204', 60),
  (3, 'Line-Follower Bot Workshop', '2026-12-12', 'Maker Lab B', 20);
insert into public.rsvps (event_id, student_name, student_email, created_at) values
  (101, 'Maya Patel', 'maya@campus.edu', '2026-11-20T14:10:00Z'),
  (101, 'Jordan Kim', 'jordan@campus.edu', '2026-11-20T16:35:00Z'),
  (102, 'Elena Morales', 'elena@campus.edu', '2026-11-21T09:15:00Z');
