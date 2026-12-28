/*
 * db.js — Data Layer for Campus Club Events (Supabase)
 *
 * Every call returns { ok: true, data } or { ok: false, error: { code, message, details } }.
 * There are deliberately no duplicate, delete or capacity checks here: PostgreSQL
 * enforces those rules and its real error code and message are passed to the UI.
 */

(function () {
  const TIMEOUT_MS = 10000;

  const ONLINE_MESSAGE = "Connected to Supabase. Changes are stored in PostgreSQL.";
  const OFFLINE_MESSAGE =
    "Offline: Supabase can't be reached. Free projects pause when idle, so check the project in the Supabase dashboard, then press Refresh Tables or reload.";
  const NOT_CONFIGURED_MESSAGE =
    "Offline: the Supabase library did not load, or config.js has no URL and key.";

  let client = null;
  let mode = "offline"; // "supabase" | "offline"
  let statusMessage = NOT_CONFIGURED_MESSAGE;
  let lastLog = { ok: true, action: "INIT", message: "Starting up." };

  function recordLog(ok, action, message) {
    lastLog = { ok, action, message, at: new Date().toLocaleTimeString() };
  }

  function createClient() {
    const cfg = window.APP_CONFIG || {};
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
    return window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      global: {
        // Without a timeout a paused or unreachable project can leave the page waiting.
        fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
      }
    });
  }

  // Runs one Supabase request, tracks whether the server was reachable and normalises errors.
  async function send(request) {
    if (!client) {
      return { ok: false, error: { code: "OFFLINE", message: NOT_CONFIGURED_MESSAGE, details: null } };
    }

    const { data, error, status } = await request(client);

    // status 0 = no answer at all; 502 and above (including 540, "project paused") = gateway.
    const unreachable = status === 0 || status >= 502;
    mode = unreachable ? "offline" : "supabase";
    statusMessage = unreachable ? OFFLINE_MESSAGE : ONLINE_MESSAGE;

    if (error || unreachable) {
      return {
        ok: false,
        error: {
          code: (error && error.code) || (unreachable ? "OFFLINE" : `HTTP_${status}`),
          message: (error && error.message) || `Request failed with HTTP ${status}.`,
          details: (error && error.details) || null
        }
      };
    }
    return { ok: true, data };
  }

  function describe(error) {
    return `[${error.code}] ${error.message}${error.details ? ` (${error.details})` : ""}`;
  }

  // Logs the outcome of a change so the DB Inspector can show it.
  function logged(action, result, success) {
    if (result.ok) recordLog(true, action, success(result.data));
    else recordLog(false, action, describe(result.error));
    return result;
  }

  // A delete or update that matched no rows is an error, not a silent success.
  function oneRow(result, what) {
    if (!result.ok) return result;
    if (!result.data.length) {
      return {
        ok: false,
        error: { code: "NO_ROWS", message: `0 rows affected: ${what} was not found (it may already be gone).`, details: null }
      };
    }
    return { ok: true, data: result.data[0] };
  }

  // Empty form fields become null, so the database's NOT NULL rule rejects them.
  function text(value) {
    const trimmed = String(value ?? "").trim();
    return trimmed === "" ? null : trimmed;
  }

  function num(value) {
    const t = text(value);
    return t === null ? null : Number(t);
  }

  async function fetchTables() {
    const [clubs, events, rsvps] = await Promise.all(
      ["clubs", "events", "rsvps"].map((table) => send((db) => db.from(table).select("*").order("id")))
    );
    const failed = [clubs, events, rsvps].find((r) => !r.ok);
    if (failed) return failed;
    return { ok: true, data: { clubs: clubs.data, events: events.data, rsvps: rsvps.data } };
  }

  window.AppDB = {
    async init() {
      client = createClient();
      const probe = await send((db) => db.from("clubs").select("id").limit(1));
      recordLog(probe.ok, "INIT", probe.ok ? statusMessage : describe(probe.error));
      return { mode, message: statusMessage };
    },

    getStatus() {
      return { mode, message: statusMessage, lastLog };
    },

    getAll: fetchTables,

    async createClub({ name, category, contact_email }) {
      const row = { name: text(name), category: text(category), contact_email: text(contact_email) };
      const res = await send((db) => db.from("clubs").insert(row).select().single());
      return logged("INSERT clubs", res, (c) => `Added club #${c.id} (${c.name}).`);
    },

    async renameClub(id, newName) {
      const res = await send((db) => db.from("clubs").update({ name: text(newName) }).eq("id", Number(id)).select());
      return logged("UPDATE clubs", oneRow(res, `club #${id}`), (c) => `Renamed club #${c.id} to "${c.name}".`);
    },

    async deleteClub(id) {
      const res = await send((db) => db.from("clubs").delete().eq("id", Number(id)).select());
      return logged("DELETE clubs", oneRow(res, `club #${id}`), (c) => `Deleted club #${c.id}.`);
    },

    async createEvent({ club_id, title, event_date, location, capacity }) {
      const row = {
        club_id: num(club_id),
        title: text(title),
        event_date: text(event_date),
        location: text(location),
        capacity: num(capacity)
      };
      const res = await send((db) => db.from("events").insert(row).select().single());
      return logged("INSERT events", res, (e) => `Added event #${e.id} (${e.title}).`);
    },

    async deleteEvent(id) {
      const res = await send((db) => db.from("events").delete().eq("id", Number(id)).select());
      return logged("DELETE events", oneRow(res, `event #${id}`), (e) => `Deleted event #${e.id} and its RSVPs.`);
    },

    async createRsvp({ event_id, student_name, student_email }) {
      const row = { event_id: num(event_id), student_name: text(student_name), student_email: text(student_email) };
      const res = await send((db) => db.from("rsvps").insert(row).select().single());
      return logged("INSERT rsvps", res, (r) => `Added RSVP #${r.id} for event #${r.event_id}.`);
    },

    async deleteRsvp(id) {
      const res = await send((db) => db.from("rsvps").delete().eq("id", Number(id)).select());
      return logged("DELETE rsvps", oneRow(res, `RSVP #${id}`), (r) => `Deleted RSVP #${r.id}.`);
    },

    async getInspectorSnapshot() {
      const res = await fetchTables();
      const data = res.ok ? res.data : { clubs: [], events: [], rsvps: [] };
      return {
        mode,
        statusMessage,
        lastLog: res.ok ? lastLog : { ok: false, action: "SELECT", message: describe(res.error) },
        syncedAt: new Date().toLocaleTimeString(),
        tables: [
          {
            name: "clubs",
            columns: [{ key: "id", badge: "PK" }, { key: "name" }, { key: "category" }, { key: "contact_email" }],
            rows: data.clubs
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
            rows: data.events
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
            rows: data.rsvps
          }
        ]
      };
    }
  };
})();
