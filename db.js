/*
 * db.js — Data Layer for Campus Club Events
 *
 * RIGHT NOW: This file stores clubs, events, and RSVPs in plain JavaScript arrays.
 * Reloading the page wipes every change.
 *
 * YOUR GOAL (with your AI coding tool):
 * Replace the in-memory functions below with real Supabase queries using:
 *   const client = window.supabase.createClient(
 *     window.APP_CONFIG.SUPABASE_URL,
 *     window.APP_CONFIG.SUPABASE_ANON_KEY
 *   );
 *
 * IMPORTANT CONTRACT:
 * Keep the window.AppDB method names and return shapes the same so app.js and the
 * DB Inspector work without rewriting the whole UI:
 *   - Every mutation returns { ok: true, data, summary } or { ok: false, error: { code, message, details } }
 *   - Do NOT add fake client-side duplicate/delete checks here; let PostgreSQL constraints enforce them
 *     and return the real Supabase error object so you can see it in the app and DB Inspector.
 *   - If Supabase is configured in config.js but unreachable (for example, paused after 7 days on the
 *     Free plan), set mode to "offline" so the app can display a helpful banner.
 */

(function () {
  const INITIAL_CLUBS = [
    { id: 1, name: "Outdoor Adventure Club", category: "Recreation", contact_email: "outdoors@campus.edu" },
    { id: 2, name: "Campus Film Society", category: "Arts", contact_email: "film@campus.edu" },
    { id: 3, name: "Robotics Builders", category: "Engineering", contact_email: "robotics@campus.edu" }
  ];

  const INITIAL_EVENTS = [
    { id: 101, club_id: 1, title: "Sunset Ridge Hike", event_date: "2026-12-05", location: "North Trailhead", capacity: 25 },
    { id: 102, club_id: 2, title: "Sci-Fi Short Film Night", event_date: "2026-12-08", location: "Student Union Room 204", capacity: 60 },
    { id: 103, club_id: 3, title: "Line-Follower Bot Workshop", event_date: "2026-12-12", location: "Maker Lab B", capacity: 20 }
  ];

  const INITIAL_RSVPS = [
    { id: 1001, event_id: 101, student_name: "Maya Patel", student_email: "maya@campus.edu", created_at: "2026-11-20T14:10:00Z" },
    { id: 1002, event_id: 101, student_name: "Jordan Kim", student_email: "jordan@campus.edu", created_at: "2026-11-20T16:35:00Z" },
    { id: 1003, event_id: 102, student_name: "Elena Morales", student_email: "elena@campus.edu", created_at: "2026-11-21T09:15:00Z" }
  ];

  let clubs = INITIAL_CLUBS.map((r) => ({ ...r }));
  let events = INITIAL_EVENTS.map((r) => ({ ...r }));
  let rsvps = INITIAL_RSVPS.map((r) => ({ ...r }));
  let nextClubId = 4;
  let nextEventId = 104;
  let nextRsvpId = 1004;

  let mode = "mock"; // "mock" | "supabase" | "offline"
  let statusMessage = "In-memory starter data — refreshing the page resets all changes.";
  let lastLog = { ok: true, action: "INIT", message: "Loaded starter seed arrays in browser memory." };

  function recordLog(ok, action, message) {
    lastLog = { ok, action, message, at: new Date().toLocaleTimeString() };
  }

  window.AppDB = {
    async init() {
      const cfg = window.APP_CONFIG || {};
      if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
        mode = "mock";
        statusMessage = "Supabase credentials are set in config.js, but db.js is still using in-memory mock arrays. Replace db.js with Supabase queries.";
      } else {
        mode = "mock";
        statusMessage = "In-memory starter data — refreshing the page resets all changes.";
      }
      recordLog(true, "INIT", statusMessage);
      return { mode, message: statusMessage };
    },

    getStatus() {
      return { mode, message: statusMessage, lastLog };
    },

    async getAll() {
      return {
        ok: true,
        data: {
          clubs: clubs.map((r) => ({ ...r })),
          events: events.map((r) => ({ ...r })),
          rsvps: rsvps.map((r) => ({ ...r }))
        }
      };
    },

    async createClub({ name, category, contact_email }) {
      const row = {
        id: nextClubId++,
        name: (name || "").trim(),
        category: (category || "").trim(),
        contact_email: (contact_email || "").trim()
      };
      clubs.push(row);
      recordLog(true, "INSERT clubs", `Added club #${row.id} (${row.name || "unnamed"}) in memory.`);
      return { ok: true, data: row };
    },

    async renameClub(id, newName) {
      const club = clubs.find((c) => String(c.id) === String(id));
      if (!club) {
        const error = { code: "MOCK_404", message: `Club #${id} not found.` };
        recordLog(false, "UPDATE clubs", error.message);
        return { ok: false, error };
      }
      club.name = (newName || "").trim();
      recordLog(true, "UPDATE clubs", `Renamed club #${club.id} to "${club.name}" in memory.`);
      return { ok: true, data: { ...club } };
    },

    async deleteClub(id) {
      clubs = clubs.filter((c) => String(c.id) !== String(id));
      recordLog(true, "DELETE clubs", `Deleted club #${id} in memory (notice what happened to its events!).`);
      return { ok: true };
    },

    async createEvent({ club_id, title, event_date, location, capacity }) {
      const row = {
        id: nextEventId++,
        club_id: club_id === "" || club_id === null || club_id === undefined ? null : Number(club_id),
        title: (title || "").trim(),
        event_date: (event_date || "").trim(),
        location: (location || "").trim(),
        capacity: capacity === "" || capacity === null || capacity === undefined ? null : Number(capacity)
      };
      events.push(row);
      recordLog(true, "INSERT events", `Added event #${row.id} (${row.title || "untitled"}) in memory.`);
      return { ok: true, data: row };
    },

    async deleteEvent(id) {
      events = events.filter((e) => String(e.id) !== String(id));
      recordLog(true, "DELETE events", `Deleted event #${id} in memory (notice what happened to its RSVPs!).`);
      return { ok: true };
    },

    async createRsvp({ event_id, student_name, student_email }) {
      const row = {
        id: nextRsvpId++,
        event_id: event_id === "" || event_id === null || event_id === undefined ? null : Number(event_id),
        student_name: (student_name || "").trim(),
        student_email: (student_email || "").trim(),
        created_at: new Date().toISOString()
      };
      rsvps.push(row);
      recordLog(true, "INSERT rsvps", `Added RSVP #${row.id} for event #${row.event_id} in memory.`);
      return { ok: true, data: row };
    },

    async deleteRsvp(id) {
      rsvps = rsvps.filter((r) => String(r.id) !== String(id));
      recordLog(true, "DELETE rsvps", `Deleted RSVP #${id} in memory.`);
      return { ok: true };
    },

    async getInspectorSnapshot() {
      return {
        mode,
        statusMessage,
        lastLog,
        syncedAt: new Date().toLocaleTimeString(),
        tables: [
          {
            name: "clubs",
            columns: [
              { key: "id", badge: "PK" },
              { key: "name" },
              { key: "category" },
              { key: "contact_email" }
            ],
            rows: clubs.map((r) => ({ ...r }))
          },
          {
            name: "events",
            columns: [
              { key: "id", badge: "PK" },
              { key: "club_id", badge: "FK" },
              { key: "title" },
              { key: "event_date" },
              { key: "location" },
              { key: "capacity" }
            ],
            rows: events.map((r) => ({ ...r }))
          },
          {
            name: "rsvps",
            columns: [
              { key: "id", badge: "PK" },
              { key: "event_id", badge: "FK" },
              { key: "student_name" },
              { key: "student_email" },
              { key: "created_at" }
            ],
            rows: rsvps.map((r) => ({ ...r }))
          }
        ]
      };
    }
  };
})();
