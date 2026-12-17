// Admin page for the one-computer setup: site addresses, service health, live dates,
// results, an event timeline and the server log. Started by start.sh and bound to
// 127.0.0.1 only, so phones on the Wi-Fi cannot open it. Read-only: it never
// writes to the database, and it shows no chat text, selfies or Instagram ids.
import { SQL } from "bun";
import { networkInterfaces } from "node:os";

const PORT = Number(process.env.ADMIN_PORT ?? 8090);
const APP_PORT = Number(process.env.APP_PORT ?? 3000);
const HTTPS_PORT = Number(process.env.HTTPS_PORT ?? 8443);
const API_URL = process.env.API_URL ?? "http://127.0.0.1:54321";
const PUBLIC_URL = process.env.PUBLIC_URL ?? "";
const LOG_FILE = process.env.SERVER_LOG ?? `${import.meta.dir}/logs/server.log`;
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

Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/api/state") {
      const [h, d, log] = await Promise.all([
        health(),
        dating().catch((e: unknown) => ({ error: String(e) })),
        serverLog(),
      ]);
      return Response.json(
        { at: new Date().toISOString(), addresses: addresses(), health: h, dating: d, log },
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
