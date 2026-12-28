# Campus Club Events

Student clubs, their events and RSVPs, stored in Supabase (PostgreSQL) so data survives a refresh.

- Live app: https://campus-club-events-one.vercel.app
- Plain HTML, CSS and JavaScript. No build step and no backend server; `supabase-js` comes from the CDN.
- `config.js` holds the project URL and the **publishable** key, which is meant to be public. No secret key is used.

To run it locally, serve this folder with any static file server, or open `index.html`.

## Tables and keys

| Table | Primary key | Foreign key | Other columns |
|---|---|---|---|
| `clubs` | `id` (starts at 1) | | `name` (unique), `category`, `contact_email` |
| `events` | `id` (starts at 101) | `club_id` → `clubs.id` | `title`, `event_date`, `location`, `capacity` |
| `rsvps` | `id` (starts at 1001) | `event_id` → `events.id` | `student_name`, `student_email`, `created_at` |

One club has many events; one event has many RSVPs. `schema.sql` records the tables and indexes. It only
describes the capacity trigger and Row Level Security policies in comments, so running it alone would not
recreate those two.

## Rules and why I chose them

| Rule | How it is enforced | Why |
|---|---|---|
| A club with events cannot be deleted | `on delete restrict` | One click should not wipe out a club's whole programme or leave events without a host. |
| Deleting an event deletes its RSVPs | `on delete cascade` | An RSVP means nothing without its event. |
| One RSVP per student per event, ignoring capitals | unique index on `(event_id, lower(student_email))` | `Sam@campus.edu` and `sam@campus.edu` are the same person. |
| No RSVPs beyond capacity | trigger `rsvps_capacity` | It locks the event row, so two people cannot both take the last place. |
| Club names are unique | `unique` | Two clubs with one name cannot be told apart. |
| Required fields cannot be empty | `not null` and `check (btrim(...) <> '')` | Blank or spaces-only rows are useless. |
| Events point to the club by `id`, not by name | foreign key | A rename is one update and every event shows the new name. |

The app does no duplicate, delete or capacity checks of its own. It sends empty fields as `null`, never sends
`id` or `created_at`, shows PostgreSQL's real error code and message, and treats a delete or rename that
affects 0 rows as an error.

## Test results

Run on the live Vercel site on 28 December 2026. A script filled in and clicked the page's own forms and
buttons, and each result was read from the Database Inspector. Test rows started with `ZZ` and were all
removed afterwards, leaving the 3 clubs, 3 events and 3 RSVPs that were there before.

| # | Test | What actually happened | Result |
|---|---|---|---|
| 1 | Add a club, event and RSVP, then reload | Club #4, event #104 and RSVP #1004 were all still there | Pass |
| 2 | Rename a club | Its event showed the new name with the same `club_id: 4` | Pass |
| 3 | Delete a club that has events | `[23503]` violates foreign key constraint `events_club_id_fkey`; nothing deleted | Pass |
| 4 | Delete an event with 2 RSVPs | Event and both RSVPs gone; other events' RSVPs untouched | Pass |
| 5 | Same email twice, different capitals | `[23505]` duplicate key violates `rsvps_one_per_student` | Pass |
| 6a | Empty event title | `[23502]` null value in column `title` violates not-null constraint | Pass |
| 6b | Spaces-only club name sent directly to the API | HTTP 400, `23514`, violates check `clubs_name_check` | Pass |
| 7 | Capacity 1, second RSVP | `[23514]` Event is full (capacity 1) | Pass |
| 8 | Two browser tabs | Both Inspectors listed identical rows | Pass |
| extra | Delete or rename a row that does not exist | `NO_ROWS`: 0 rows affected | Pass |
| extra | Supabase unreachable (simulated with a wrong address) | Offline banner and "Supabase Unreachable" after about 7 seconds | Pass |

Failed inserts still use up an id, so gaps such as event #105 or RSVP #1005 are normal.

## Not tested

- A really paused Supabase project (only simulated).
- Typing into the browser's rename dialog by hand (the script supplied the name).
- Two people taking the last place at the same moment.
- Other browsers and phone screen sizes.

## Limits

This is a class demo with no sign-in. Anyone who opens the site can add and delete rows, rename clubs and
read every RSVP name and email in the Inspector. Use made-up data only.
