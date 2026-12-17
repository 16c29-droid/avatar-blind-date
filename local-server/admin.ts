// Admin page for the one-computer setup: site addresses, service health, live dates,
// results, an event timeline, the server log, and each room's chat and selfies.
// Started by start.sh and bound to 127.0.0.1 only, so phones on the Wi-Fi cannot
// open it. It never writes to the database; it can send a notice to every open page
// (a realtime broadcast, see src/components/AnnouncementBanner.tsx).
//
// It also archives every chat message and every revealed selfie into logs/
// (chat/<date>.log, photos/<date>/*.jpg) as they happen, so the record survives a
// database reset. Instagram ids are neither shown nor archived.
import { SQL } from "bun";
import { mkdir, rename } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";

const PORT = Number(process.env.ADMIN_PORT ?? 8090);
const APP_PORT = Number(process.env.APP_PORT ?? 3000);
const HTTPS_PORT = Number(process.env.HTTPS_PORT ?? 8443);
const API_URL = process.env.API_URL ?? "http://127.0.0.1:54321";
const PUBLIC_URL = process.env.PUBLIC_URL ?? "";
const LOG_DIR = `${import.meta.dir}/logs`;
// While this file exists, Caddy shows phones maintenance.html instead of the app.
const MAINTENANCE_FLAG = `${LOG_DIR}/MAINTENANCE`;
const maintenanceOn = () => existsSync(MAINTENANCE_FLAG);
const SERVICE_ROLE_KEY = process.env.SERVICE_ROLE_KEY ?? "";
const LOG_FILE = process.env.SERVER_LOG ?? `${LOG_DIR}/server.log`;
const db = new SQL(process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres");

// Interfaces whose Wi-Fi card runs in AP mode, i.e. this computer's hotspot.
function hotspotInterfaces(): Set<string> {
  try {
    const out = Bun.spawnSync(["iw", "dev"]).stdout.toString();
    const aps = new Set<string>();
    let dev = "";
    for (const line of out.split("\n")) {
      const t = line.trim().split(/\s+/);
      if (t[0] === "Interface") dev = t[1] ?? "";
      if (t[0] === "type" && t[1] === "AP" && dev) aps.add(dev);
    }
    return aps;
  } catch {
    return new Set();
  }
}

function addresses() {
  const built = PUBLIC_URL ? new URL(PUBLIC_URL).hostname : "";
  const aps = hotspotInterfaces();
  const list: { iface: string; ip: string; url: string; kind: string; built: boolean }[] = [];
  for (const [iface, addrs] of Object.entries(networkInterfaces())) {
    if (iface.startsWith("docker") || iface.startsWith("br-") || iface.startsWith("veth")) continue;
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" || a.internal) continue;
      list.push({
        iface,
        ip: a.address,
        url: `https://${a.address}:${HTTPS_PORT}`,
        kind: aps.has(iface) ? "핫스팟" : iface.startsWith("wl") ? "와이파이" : "유선",
        built: a.address === built,
      });
    }
  }
  list.sort((x, y) => Number(y.built) - Number(x.built));
  return { public: PUBLIC_URL, local: `https://localhost:${HTTPS_PORT}`, list };
}

async function check(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(1500),
      // Caddy's certificate is from its own local CA.
      tls: { rejectUnauthorized: false },
    } as RequestInit);
    return res.status < 500;
  } catch {
    return false;
  }
}

async function health() {
  const [app, https, supabase, database] = await Promise.all([
    check(`http://127.0.0.1:${APP_PORT}/`),
    check(`https://localhost:${HTTPS_PORT}/`),
    check(`${API_URL}/rest/v1/`),
    db`select 1`.then(() => true, () => false),
  ]);
  return { app, https, supabase, database };
}

// "Today" is the festival's day in Korea, whatever the database's time zone.
const TODAY = `date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'`;

async function dating() {
  const [counts] = await db.unsafe(`
    select
      (select count(*) from players)::int                                         as players,
      (select count(*) from players where created_at >= ${TODAY})::int            as players_today,
      (select count(*) from queue where last_seen > now() - interval '12 seconds')::int as waiting,
      (select count(*) from rooms where status = 'chat' and now() < ends_at)::int  as chatting,
      (select count(*) from rooms where status = 'chat' and now() >= ends_at
                                   and now() < ends_at + interval '60 seconds')::int as choosing,
      (select count(*) from rooms where created_at >= ${TODAY})::int               as rooms_today,
      (select count(*) from rooms where status = 'matched' and created_at >= ${TODAY})::int as matched_today,
      (select count(*) from rooms where status = 'ended' and created_at >= ${TODAY})::int   as ended_today,
      (select count(*) from rooms where status = 'chat' and now() >= ends_at + interval '60 seconds'
                                   and created_at >= ${TODAY})::int                as abandoned_today,
      (select count(*) from messages where created_at >= ${TODAY})::int            as messages_today
  `);

  const waiting = await db`
    select p.nickname, p.mbti, p.avatar->>'character' as character, q.joined_at, q.last_seen,
           q.last_seen > now() - interval '12 seconds' as active
    from queue q join players p on p.id = q.player_id
    where q.last_seen > now() - interval '2 minutes'
    order by q.joined_at`;

  // One row per room with derived state; "live" covers the 3 minutes plus the
  // 60 seconds join_queue still treats as the same date.
  const rooms = await db`
    select r.id, r.created_at, r.ends_at, now() as now,
           a.nickname as a_nick, a.mbti as a_mbti, a.avatar->>'character' as a_char,
           b.nickname as b_nick, b.mbti as b_mbti, b.avatar->>'character' as b_char,
           r.a_choice is not null as a_chose, r.b_choice is not null as b_chose,
           (r.a_selfie is not null)::int + (r.b_selfie is not null)::int as selfies,
           (r.a_insta is not null)::int + (r.b_insta is not null)::int as instas,
           (select count(*) from messages m where m.room_id = r.id)::int as messages,
           case
             when r.status = 'matched' then 'matched'
             when r.status = 'ended' then 'ended'
             when now() < r.ends_at then 'chatting'
             when now() < r.ends_at + interval '60 seconds' then 'choosing'
             else 'abandoned'
           end as state
    from rooms r join players a on a.id = r.a_id join players b on b.id = r.b_id
    order by r.created_at desc
    limit 60`;

  const events = await db`
    select * from (
      select created_at as at, 'join' as kind, nickname as a, mbti as b from players
      union all
      select r.created_at, 'match', a.nickname, b.nickname
      from rooms r join players a on a.id = r.a_id join players b on b.id = r.b_id
    ) e order by at desc limit 80`;

  return { counts, waiting, rooms, events };
}

// Last lines of start.sh's log, with colour codes removed and Caddy's JSON lines
// turned into one readable line each.
async function serverLog(lines = 250) {
  const file = Bun.file(LOG_FILE);
  if (!(await file.exists())) return [];
  const size = file.size;
  const text = await file.slice(Math.max(0, size - 96 * 1024), size).text();
  return text
    .split("\n")
    .slice(1) // first line may be cut
    .filter((l) => l.trim())
    .slice(-lines)
    .map((raw) => {
      const line = raw.replace(/\x1b\[[0-9;]*m/g, "");
      if (line.startsWith("{")) {
        try {
          const j = JSON.parse(line) as Record<string, unknown>;
          const ts = typeof j.ts === "number" ? new Date(j.ts * 1000).toISOString() : "";
          const extra = ["logger", "error", "identifier", "address"]
            .filter((k) => j[k] !== undefined)
            .map((k) => `${k}=${typeof j[k] === "string" ? j[k] : JSON.stringify(j[k])}`)
            .join(" ");
          return { level: String(j.level ?? "info"), ts, text: `[caddy] ${j.msg ?? ""} ${extra}`.trim() };
        } catch {
          /* not JSON after all */
        }
      }
      const level = /\b(error|failed|missing)\b/i.test(line) ? "error" : /\bwarn(ing)?:/i.test(line) ? "warn" : "info";
      return { level, ts: "", text: line };
    });
}

// ---- Archive: chat and selfies to files -------------------------------------------

const CHAR: Record<string, string> = { svg: "직접 꾸미기", dafeiyu: "DeepSeek짱", miku: "미쿠" };
const RESULT: Record<string, string> = {
  matched: "서로 O — 얼굴 공개",
  ended: "끝남 (X)",
  abandoned: "중간에 나감",
};
// Korean local time, "2026-12-17 17:36:05".
const kst = (t: Date | string) =>
  new Date(t).toLocaleString("sv-SE", { timeZone: "Asia/Seoul", hour12: false });
const safe = (s: string) => s.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 24) || "noname";
const short = (id: string) => id.slice(0, 8);

type ArchiveState = { lastMessageId: number; rooms: Record<string, string>; photos: string[] };
const STATE_FILE = `${LOG_DIR}/archive-state.json`;

async function loadState(): Promise<ArchiveState> {
  try {
    return (await Bun.file(STATE_FILE).json()) as ArchiveState;
  } catch {
    return { lastMessageId: 0, rooms: {}, photos: [] };
  }
}

let archiving = false;
async function archive() {
  if (archiving) return;
  archiving = true;
  try {
    const st = await loadState();
    const photos = new Set(st.photos);
    const lines: { at: number; text: string }[] = [];

    const rooms = await db`
      select r.id, r.created_at, a.nickname as a_nick, a.mbti as a_mbti, a.avatar->>'character' as a_char,
             b.nickname as b_nick, b.mbti as b_mbti, b.avatar->>'character' as b_char,
             r.a_selfie is not null as has_a, r.b_selfie is not null as has_b,
             case
               when r.status = 'matched' then 'matched'
               when r.status = 'ended' then 'ended'
               when now() < r.ends_at + interval '60 seconds' then 'live'
               else 'abandoned'
             end as state
      from rooms r join players a on a.id = r.a_id join players b on b.id = r.b_id
      order by r.created_at`;
    for (const r of rooms) {
      const tag = `[방 ${short(r.id)}]`;
      if (!(r.id in st.rooms)) {
        lines.push({
          at: +new Date(r.created_at),
          text: `${kst(r.created_at)} ${tag} ── 매칭: ${r.a_nick}(${r.a_mbti}·${CHAR[r.a_char] ?? "직접 꾸미기"}) ♥ ${r.b_nick}(${r.b_mbti}·${CHAR[r.b_char] ?? "직접 꾸미기"})`,
        });
      }
      // Photos taken during the date: only for mutual-O rooms, like the reveal itself.
      if (r.state === "matched") {
        const snaps = await db`
          select s.id, s.image, s.player_id = rm.a_id as is_a
          from room_snapshots s join rooms rm on rm.id = s.room_id
          where s.room_id = ${r.id} order by s.id`.catch(() => []);
        for (const [i, s] of snaps.entries()) {
          const key = `snap:${s.id}`;
          if (photos.has(key)) continue;
          const data = String(s.image ?? "");
          const nick = s.is_a ? r.a_nick : r.b_nick;
          const started = kst(r.created_at);
          const dir = `${LOG_DIR}/photos/${started.slice(0, 10)}`;
          await mkdir(dir, { recursive: true });
          const file = `${dir}/${started.slice(11).replaceAll(":", "")}_${short(r.id)}_대화중${i + 1}_${safe(nick)}.jpg`;
          await Bun.write(file, Buffer.from(data.slice(data.indexOf(",") + 1), "base64"));
          photos.add(key);
          lines.push({ at: Date.now(), text: `${kst(new Date())} [방 ${short(r.id)}] ── 대화 중 사진 공개: ${nick} → ${file.slice(LOG_DIR.length + 1)}` });
        }
      }
      if (r.state !== "live" && st.rooms[r.id] !== r.state) {
        lines.push({ at: Date.now(), text: `${kst(new Date())} ${tag} ── 결과: ${RESULT[r.state]}` });
      }
      st.rooms[r.id] = r.state;

      for (const side of ["a", "b"] as const) {
        const key = `${r.id}:${side}`;
        if (!(side === "a" ? r.has_a : r.has_b) || photos.has(key)) continue;
        const [row] = await db.unsafe(`select ${side}_selfie as selfie from rooms where id = $1`, [r.id]);
        const data = String(row?.selfie ?? "");
        const b64 = data.slice(data.indexOf(",") + 1);
        if (!b64) continue;
        const nick = side === "a" ? r.a_nick : r.b_nick;
        // Named after the date's start, so a room's two photos sit together.
        const started = kst(r.created_at);
        const dir = `${LOG_DIR}/photos/${started.slice(0, 10)}`;
        await mkdir(dir, { recursive: true });
        const file = `${dir}/${started.slice(11).replaceAll(":", "")}_${short(r.id)}_${safe(nick)}.jpg`;
        const now = kst(new Date());
        await Bun.write(file, Buffer.from(b64, "base64"));
        photos.add(key);
        lines.push({ at: Date.now(), text: `${now} [방 ${short(r.id)}] ── 셀카 공개: ${nick} → ${file.slice(LOG_DIR.length + 1)}` });
      }
    }

    const msgs = await db`
      select m.id, m.created_at, m.room_id, m.body, p.nickname
      from messages m join players p on p.id = m.sender_id
      where m.id > ${st.lastMessageId}
      order by m.id limit 2000`;
    for (const m of msgs) {
      lines.push({
        at: +new Date(m.created_at),
        text: `${kst(m.created_at)} [방 ${short(m.room_id)}] ${m.nickname}: ${String(m.body).replace(/\s*\n\s*/g, " ⏎ ")}`,
      });
      st.lastMessageId = Math.max(st.lastMessageId, Number(m.id));
    }

    // Append in time order, one file per Korean date.
    lines.sort((x, y) => x.at - y.at);
    const byDay = new Map<string, string[]>();
    for (const l of lines) {
      const day = l.text.slice(0, 10);
      byDay.set(day, [...(byDay.get(day) ?? []), l.text]);
    }
    await mkdir(`${LOG_DIR}/chat`, { recursive: true });
    for (const [day, ls] of byDay) {
      const f = Bun.file(`${LOG_DIR}/chat/${day}.log`);
      const old = (await f.exists()) ? await f.text() : "";
      await Bun.write(f, old + ls.join("\n") + "\n");
    }

    st.photos = [...photos];
    await Bun.write(`${STATE_FILE}.tmp`, JSON.stringify(st));
    await rename(`${STATE_FILE}.tmp`, STATE_FILE);
  } catch (e) {
    console.error("[admin] archive failed:", e);
  } finally {
    archiving = false;
  }
}
await mkdir(LOG_DIR, { recursive: true });
void archive();
setInterval(() => void archive(), 5000);

// --- notices to every open page -------------------------------------------------------
// The active notice is broadcast again every few seconds with the time it has left, so
// pages opened after it was sent still show it.
type Notice = { id: string; text: string; sentAt: number; until: number | null };
let notice: Notice | null = null;
const noticeLog: { at: string; text: string }[] = [];

async function broadcast(payload: Record<string, unknown>) {
  const res = await fetch(`${API_URL}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ messages: [{ topic: "announce", event: "announce", payload, private: false }] }),
  });
  if (!res.ok) throw new Error(`broadcast ${res.status}`);
}

function noticePayload(n: Notice) {
  const left = n.until === null ? 15 : Math.max(0, Math.round((n.until - Date.now()) / 1000));
  return { id: n.id, text: n.text, ttl: Math.min(left, 15) };
}

setInterval(() => {
  if (!notice) return;
  if (notice.until !== null && Date.now() >= notice.until) {
    notice = null;
    return;
  }
  void broadcast(noticePayload(notice)).catch((e: unknown) => console.error("[admin] notice:", e));
}, 5000);

async function setNotice(text: string, minutes: number | null) {
  if (!text) {
    notice = null;
    await broadcast({ id: crypto.randomUUID(), text: "" });
    return;
  }
  notice = {
    id: crypto.randomUUID(),
    text,
    sentAt: Date.now(),
    until: minutes === null ? null : Date.now() + minutes * 60_000,
  };
  noticeLog.unshift({ at: new Date().toISOString(), text });
  noticeLog.length = Math.min(noticeLog.length, 20);
  await broadcast(noticePayload(notice));
}

// Rooms whose date is on (chatting or choosing), each with its whole chat so far.
async function liveChats() {
  const rooms = await db`
    select r.id, r.created_at, r.ends_at, now() as now, r.a_id, r.b_id,
           a.nickname as a_nick, a.mbti as a_mbti, a.avatar->>'character' as a_char,
           b.nickname as b_nick, b.mbti as b_mbti, b.avatar->>'character' as b_char,
           case when now() < r.ends_at then 'chatting' else 'choosing' end as state
    from rooms r join players a on a.id = r.a_id join players b on b.id = r.b_id
    where r.status = 'chat' and now() < r.ends_at + interval '60 seconds'
    order by r.created_at`;
  if (!rooms.length) return [];
  const ids = rooms.map((r: { id: string }) => r.id);
  const msgs = await db`
    select room_id, sender_id, body, created_at as at from messages
    where room_id in ${db(ids)} order by id`;
  return rooms.map(({ a_id, b_id: _b, ...r }: Record<string, unknown>) => ({
    ...r,
    messages: msgs
      .filter((m: { room_id: string }) => m.room_id === r.id)
      .map((m: { sender_id: string; body: string; at: string }) => ({
        side: m.sender_id === a_id ? "a" : "b",
        body: m.body,
        at: m.at,
      })),
  }));
}

// One room's transcript and selfies, for the admin page's room panel.
async function room(id: string) {
  const [r] = await db`
    select r.id, r.status, r.created_at, r.ends_at, r.a_id, r.b_id, r.a_selfie, r.b_selfie,
           a.nickname as a_nick, a.mbti as a_mbti, a.avatar->>'character' as a_char,
           b.nickname as b_nick, b.mbti as b_mbti, b.avatar->>'character' as b_char
    from rooms r join players a on a.id = r.a_id join players b on b.id = r.b_id
    where r.id = ${id}`;
  if (!r) return null;
  const messages = await db`
    select created_at as at, body, case when sender_id = ${r.a_id} then 'a' else 'b' end as side
    from messages where room_id = ${id} order by id`;
  // Photos taken during the date, once both chose O (the players see them then too).
  const snapshots =
    r.status === "matched"
      ? await db`
          select image, case when player_id = ${r.a_id} then 'a' else 'b' end as side
          from room_snapshots where room_id = ${id} order by id`.catch(() => [])
      : [];
  const { a_id: _a, b_id: _b, ...rest } = r;
  return { ...rest, messages, snapshots };
}

Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    const roomMatch = pathname.match(/^\/api\/room\/([0-9a-f-]{36})$/);
    if (roomMatch) {
      const r = await room(roomMatch[1]!);
      return r ? Response.json(r, { headers: { "cache-control": "no-store" } }) : new Response("not found", { status: 404 });
    }
    if (pathname === "/api/maintenance" && req.method === "POST") {
      // Only this page's own requests: a cross-site form cannot send JSON with this header.
      if (req.headers.get("content-type") !== "application/json") return new Response("bad request", { status: 400 });
      const body = (await req.json().catch(() => null)) as { on?: unknown } | null;
      if (typeof body?.on !== "boolean") return new Response("bad request", { status: 400 });
      if (body.on) {
        mkdirSync(LOG_DIR, { recursive: true });
        writeFileSync(MAINTENANCE_FLAG, new Date().toISOString() + "\n");
      } else rmSync(MAINTENANCE_FLAG, { force: true });
      return Response.json({ maintenance: maintenanceOn() });
    }
    if (pathname === "/api/notice" && req.method === "POST") {
      if (req.headers.get("content-type") !== "application/json") return new Response("bad request", { status: 400 });
      const body = (await req.json().catch(() => null)) as { text?: unknown; minutes?: unknown } | null;
      const text = typeof body?.text === "string" ? body.text.trim().slice(0, 300) : "";
      const minutes = typeof body?.minutes === "number" && body.minutes > 0 ? body.minutes : null;
      try {
        await setNotice(text, minutes);
      } catch (e) {
        return Response.json({ error: String(e) }, { status: 502 });
      }
      return Response.json({ ok: true });
    }
    if (pathname === "/api/state") {
      const [h, d, log, live] = await Promise.all([
        health(),
        dating().catch((e: unknown) => ({ error: String(e) })),
        serverLog(),
        liveChats().catch(() => []),
      ]);
      return Response.json(
        {
          at: new Date().toISOString(),
          addresses: addresses(),
          health: h,
          dating: d,
          log,
          logDir: LOG_DIR,
          maintenance: maintenanceOn(),
          notice: notice && { text: notice.text, sentAt: notice.sentAt, until: notice.until },
          noticeLog,
          live,
        },
        { headers: { "cache-control": "no-store" } },
      );
    }
    if (pathname === "/") {
      return new Response(Bun.file(`${import.meta.dir}/admin.html`), {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    return new Response("not found", { status: 404 });
  },
});
console.log(`[admin] http://127.0.0.1:${PORT}`);
