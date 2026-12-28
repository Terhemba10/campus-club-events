create table clubs (
  id bigint generated always as identity primary key,
  name text not null unique check (btrim(name) <> ''),
  category text not null check (btrim(category) <> ''),
  contact_email text not null check (contact_email like '%_@_%'));
create table events (
  id bigint generated always as identity (start with 101) primary key,
  club_id bigint not null references clubs(id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  event_date date not null,
  location text not null check (btrim(location) <> ''),
  capacity integer not null check (capacity > 0));
create table rsvps (
  id bigint generated always as identity (start with 1001) primary key,
  event_id bigint not null references events(id) on delete cascade,
  student_name text not null check (btrim(student_name) <> ''),
  student_email text not null check (student_email like '%_@_%'),
  created_at timestamptz not null default now());
create index events_club_id_idx on events (club_id);
create unique index rsvps_one_per_student on rsvps (event_id, lower(student_email));
-- Trigger rsvps_capacity (function enforce_capacity, security definer) locks the
-- event row and rejects an RSVP with code 23514 when the event is full.
-- Row level security is on. The anon role can select, insert and delete on all
-- three tables, and can update only clubs.name. It cannot set id or created_at.
