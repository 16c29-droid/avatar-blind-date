// Expressions and pose animations the models' creators ship as VTube Studio hotkeys,
// played on top of face tracking. Several can be on at once, like VTube Studio's toggles.
// The files sit next to each model (exp/<id>.exp3.json, motion/<id>_on|_off.motion3.json),
// installed by scripts/setup-live2d.py.

/** One button: an expression (exp3.json) or a pose that animates in and out (motion3.json). */
export type Live2DAction = {
  id: string;
  label: string;
  kind: "exp" | "pose";
  /** Actions in one group exclude each other (two eye shapes, two hand poses). */
  group?: string;
  category: "face" | "body" | "deco";
};

export const ACTION_CATEGORIES = [
  { id: "face", label: "표정" },
  { id: "body", label: "동작" },
  { id: "deco", label: "꾸미기" },
] as const;

/** Turns `id` on or off in `active`, dropping the others of its group when it goes on. */
export function toggleAction(
  actions: readonly Live2DAction[],
  active: readonly string[],
  id: string,
): string[] {
  if (active.includes(id)) return active.filter((a) => a !== id);
  const group = actions.find((a) => a.id === id)?.group;
  const rest = group
    ? active.filter((a) => actions.find((x) => x.id === a)?.group !== group)
    : [...active];
  return [...rest, id];
}

/** Keeps only known ids, at most one per group; for lists that came over the network. */
export function cleanActions(actions: readonly Live2DAction[], ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  let out: string[] = [];
  for (const id of ids) {
    if (typeof id === "string" && actions.some((a) => a.id === id) && !out.includes(id)) {
      out = toggleAction(actions, out, id);
    }
  }
  return out;
}

/** A tiny observable list of active action ids, read by the avatar on every frame. */
export type ActionStore = {
  get: () => readonly string[];
  set: (ids: readonly string[]) => void;
  subscribe: (listener: () => void) => () => void;
};

const NONE: readonly string[] = [];

export function createActionStore(): ActionStore {
  let value = NONE;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (ids) => {
      value = ids.length ? ids : NONE;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// --- file formats --------------------------------------------------------------------

type Blend = "Add" | "Multiply" | "Overwrite";
type ExpParam = { id: string; value: number; blend: Blend };

type Segment = {
  type: number;
  t0: number;
  v0: number;
  t1: number;
  v1: number;
  c1: number;
  c2: number;
};
type Curve = { id: string; segments: Segment[]; last: number };
type Motion = { duration: number; curves: Curve[] };

function parseExpression(json: unknown): ExpParam[] {
  const params = (json as { Parameters?: unknown }).Parameters;
  if (!Array.isArray(params)) return [];
  return params.flatMap((p: { Id?: unknown; Value?: unknown; Blend?: unknown }) =>
    typeof p.Id === "string" && typeof p.Value === "number"
      ? [
          {
            id: p.Id,
            value: p.Value,
            blend: p.Blend === "Multiply" || p.Blend === "Overwrite" ? p.Blend : "Add",
          },
        ]
      : [],
  );
}

function parseMotion(json: unknown): Motion {
  const data = json as { Meta?: { Duration?: unknown }; Curves?: unknown };
  const duration = typeof data.Meta?.Duration === "number" ? data.Meta.Duration : 1;
  const curves: Curve[] = [];
  for (const c of Array.isArray(data.Curves) ? data.Curves : []) {
    const { Target, Id, Segments } = c as { Target?: unknown; Id?: unknown; Segments?: unknown };
    if (Target !== "Parameter" || typeof Id !== "string" || !Array.isArray(Segments)) continue;
    const s = Segments as number[];
    const segments: Segment[] = [];
    let t0 = s[0] ?? 0;
    let v0 = s[1] ?? 0;
    let i = 2;
    while (i < s.length) {
      const type = s[i] ?? 0;
      if (type === 1) {
        // Bezier: two control points, then the end point.
        const seg = {
          type,
          t0,
          v0,
          c1: s[i + 2] ?? v0,
          c2: s[i + 4] ?? v0,
          t1: s[i + 5] ?? t0,
          v1: s[i + 6] ?? v0,
        };
        segments.push(seg);
        i += 7;
      } else {
        segments.push({ type, t0, v0, c1: 0, c2: 0, t1: s[i + 1] ?? t0, v1: s[i + 2] ?? v0 });
        i += 3;
      }
      const lastSeg = segments[segments.length - 1];
      if (lastSeg) {
        t0 = lastSeg.t1;
        v0 = lastSeg.v1;
      }
    }
    curves.push({ id: Id, segments, last: v0 });
  }
  return { duration, curves };
}

function sample(curve: Curve, t: number): number {
  for (const seg of curve.segments) {
    if (t > seg.t1) continue;
    if (t < seg.t0) return seg.v0;
    const u = seg.t1 > seg.t0 ? (t - seg.t0) / (seg.t1 - seg.t0) : 1;
    switch (seg.type) {
      case 0:
        return seg.v0 + (seg.v1 - seg.v0) * u;
      case 1: {
        const k = 1 - u;
        return (
          k * k * k * seg.v0 + 3 * k * k * u * seg.c1 + 3 * k * u * u * seg.c2 + u * u * u * seg.v1
        );
      }
      case 2:
        return u >= 1 ? seg.v1 : seg.v0; // stepped
      default:
        return seg.v1; // inverse stepped
    }
  }
  return curve.last;
}

const cache = new Map<string, Promise<unknown>>();
function load(url: string): Promise<unknown> {
  let pending = cache.get(url);
  if (!pending) {
    pending = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.json() as Promise<unknown>;
    });
    pending.catch(() => cache.delete(url));
    cache.set(url, pending);
  }
  return pending;
}

// --- player --------------------------------------------------------------------------

export type ParamModel = {
  getParameterIndex: (id: string) => number;
  getParameterCount: () => number;
  getParameterDefaultValue: (index: number) => number;
  getParameterValueByIndex: (index: number) => number;
  setParameterValueByIndex: (index: number, value: number) => void;
};

const FADE_S = 0.25;

type PoseState = { id: string; phase: "on" | "hold" | "off"; start: number; motion: Motion };

/**
 * Applies a model's active actions each frame. Call `reset` before the motion update
 * (so expression offsets do not pile up frame after frame) and `apply` after it.
 */
export class ActionPlayer {
  private readonly expressions = new Map<string, ExpParam[]>();
  private readonly motions = new Map<string, Motion>();
  private readonly weights = new Map<string, number>();
  private readonly touched = new Set<number>();
  private active: readonly string[] = [];
  private pose: PoseState | null = null;
  private lastNow = 0;

  constructor(
    private readonly model: ParamModel,
    private readonly dir: string,
    private readonly actions: readonly Live2DAction[],
  ) {}

  setActive(ids: readonly string[], now: number) {
    if (ids === this.active) return;
    const before = this.active;
    this.active = ids;
    for (const id of ids) {
      const action = this.actions.find((a) => a.id === id);
      if (!action) continue;
      if (action.kind === "exp" && !this.expressions.has(id)) {
        void load(`${this.dir}/exp/${id}.exp3.json`).then(
          (json) => this.expressions.set(id, parseExpression(json)),
          () => {},
        );
      }
      if (action.kind === "pose" && !before.includes(id)) this.startPose(id, "on", now);
    }
    const pose = this.pose;
    if (pose && pose.phase !== "off" && !ids.includes(pose.id)) this.startPose(pose.id, "off", now);
  }

  private startPose(id: string, phase: "on" | "off", now: number) {
    const name = `${id}_${phase}`;
    const begin = (motion: Motion) => {
      // A pose turned off before its motion loaded never showed; nothing to undo.
      if (phase === "on" && !this.active.includes(id)) return;
      // Another pose took over meanwhile: it replaces this one, no way back to play.
      if (phase === "off" && this.pose?.id !== id) return;
      this.pose = { id, phase, start: this.lastNow || now, motion };
    };
    const ready = this.motions.get(name);
    if (ready) {
      begin(ready);
      return;
    }
    void load(`${this.dir}/motion/${name}.motion3.json`).then(
      (json) => {
        const motion = parseMotion(json);
        this.motions.set(name, motion);
        begin(motion);
      },
      () => {},
    );
  }

  private index(id: string): number | null {
    const i = this.model.getParameterIndex(id);
    return i >= 0 && i < this.model.getParameterCount() ? i : null;
  }

  /** Puts every parameter an action touched back to its default before the motion update. */
  reset() {
    for (const i of this.touched) {
      this.model.setParameterValueByIndex(i, this.model.getParameterDefaultValue(i));
    }
  }

  /** `now` in seconds. */
  apply(now: number) {
    const dt = this.lastNow ? Math.min(0.5, Math.max(0, now - this.lastNow)) : 0;
    this.lastNow = now;
    const m = this.model;

    for (const action of this.actions) {
      if (action.kind !== "exp") continue;
      const target = this.active.includes(action.id) ? 1 : 0;
      const prev = this.weights.get(action.id) ?? 0;
      const w = target > prev ? Math.min(1, prev + dt / FADE_S) : Math.max(0, prev - dt / FADE_S);
      this.weights.set(action.id, w);
      const params = this.expressions.get(action.id);
      if (!params || w <= 0) continue;
      for (const p of params) {
        const i = this.index(p.id);
        if (i === null) continue;
        this.touched.add(i);
        const cur = m.getParameterValueByIndex(i);
        const next =
          p.blend === "Add"
            ? cur + p.value * w
            : p.blend === "Multiply"
              ? cur * (1 + (p.value - 1) * w)
              : cur + (p.value - cur) * w;
        m.setParameterValueByIndex(i, next);
      }
    }

    const pose = this.pose;
    if (pose) {
      const t = now - pose.start;
      if (t >= pose.motion.duration) {
        if (pose.phase === "on") pose.phase = "hold";
        else if (pose.phase === "off") this.pose = null;
      }
      if (this.pose) {
        for (const curve of pose.motion.curves) {
          const i = this.index(curve.id);
          if (i === null) continue;
          this.touched.add(i);
          m.setParameterValueByIndex(i, pose.phase === "hold" ? curve.last : sample(curve, t));
        }
      }
    }
  }
}
