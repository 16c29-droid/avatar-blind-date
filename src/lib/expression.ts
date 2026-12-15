import { useSyncExternalStore } from "react";

/**
 * A face pose, mirrored like a selfie: blinkL is the eye on the viewer's left.
 * Field order is the wire order; [min, max] is the allowed range.
 */
const RANGES = {
  blinkL: [0, 1], // 0 open .. 1 closed
  blinkR: [0, 1],
  mouth: [0, 1], // 0 closed .. 1 wide open
  smile: [0, 1],
  brow: [-1, 1], // -1 frowning .. 1 raised
  lookX: [-1, 1], // pupils: -1 screen left .. 1 screen right
  lookY: [-1, 1], // pupils: -1 down .. 1 up
  yaw: [-1, 1], // -1 looks to screen left .. 1 screen right
  pitch: [-1, 1], // -1 looks down .. 1 looks up
  roll: [-30, 30], // degrees, clockwise on screen
  fx: [-0.2, 1.2], // face centre in the mirrored 4:3 frame, 0..1
  fy: [-0.2, 1.2],
  fs: [0.02, 1.5], // face height as a share of the frame height
} as const;

type Field = keyof typeof RANGES;
const FIELDS = Object.keys(RANGES) as Field[];
export type Expr = Record<Field, number>;
export const EXPR_LENGTH = FIELDS.length;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

function build(value: (field: Field) => number): Expr {
  const out = {} as Expr;
  for (const field of FIELDS) out[field] = value(field);
  return out;
}

export function clampExpr(e: Expr): Expr {
  return build((f) => clamp(e[f], RANGES[f][0], RANGES[f][1]));
}

export function lerpExpr(from: Expr, to: Expr, t: number): Expr {
  return build((f) => from[f] + (to[f] - from[f]) * t);
}

/** Compact wire format: only these numbers ever leave the device over the broadcast. */
export function encodeExpr(e: Expr): number[] {
  return FIELDS.map((f) => Math.round(e[f] * 1000) / 1000);
}

export function decodeExpr(value: unknown): Expr | null {
  if (!Array.isArray(value) || value.length !== FIELDS.length) return null;
  if (!value.every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  const numbers = value as number[];
  return clampExpr(build((f) => numbers[FIELDS.indexOf(f)] ?? 0));
}

export type ExprStore = {
  get: () => Expr | null;
  set: (expr: Expr | null) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createExprStore(): ExprStore {
  let current: Expr | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (expr) => {
      current = expr;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useExpr(store: ExprStore): Expr | null {
  return useSyncExternalStore(store.subscribe, store.get, () => null);
}

type Category = { categoryName: string; score: number };
export type FaceBox = { x: number; y: number; size: number };

/**
 * Turns MediaPipe Face Landmarker output (unmirrored camera image) into a mirrored Expr.
 * Gains are generous on purpose so small real movements read clearly on the avatar.
 */
export function exprFromFace(
  categories: Category[],
  matrix: ArrayLike<number> | undefined,
  box: FaceBox = { x: 0.5, y: 0.5, size: 0.4 },
): Expr {
  const score = (name: string) => categories.find((c) => c.categoryName === name)?.score ?? 0;
  const blink = (name: string) => clamp((score(name) - 0.15) / 0.4);
  // Column-major 4x4: columns 1 and 2 are the face's up and forward axes in camera space (y up).
  const fx = matrix?.[8] ?? 0;
  const fy = matrix?.[9] ?? 0;
  const fz = matrix?.[10] ?? 1;
  const ux = matrix?.[4] ?? 0;
  const uy = matrix?.[5] ?? 1;
  const browUp =
    (score("browInnerUp") + (score("browOuterUpLeft") + score("browOuterUpRight")) / 2) / 2;
  const browDown = (score("browDownLeft") + score("browDownRight")) / 2;
  // "Left" is the person's own left eye; looking to their right shows on screen right when mirrored.
  const lookRight = (score("eyeLookInLeft") + score("eyeLookOutRight")) / 2;
  const lookLeft = (score("eyeLookOutLeft") + score("eyeLookInRight")) / 2;
  const lookUp = (score("eyeLookUpLeft") + score("eyeLookUpRight")) / 2;
  const lookDown = (score("eyeLookDownLeft") + score("eyeLookDownRight")) / 2;
  return clampExpr({
    blinkL: blink("eyeBlinkLeft"),
    blinkR: blink("eyeBlinkRight"),
    mouth: (score("jawOpen") - 0.03) / 0.4,
    smile: ((score("mouthSmileLeft") + score("mouthSmileRight")) / 2 - 0.05) / 0.45,
    brow: browUp / 0.4 - browDown / 0.45,
    lookX: (lookRight - lookLeft) / 0.5,
    lookY: (lookUp - lookDown) / 0.6,
    // Mirrored, so image right becomes screen left. About 30 degrees is a full turn.
    yaw: -Math.atan2(fx, fz) / 0.5,
    pitch: Math.atan2(fy, fz) / 0.42,
    roll: (-Math.atan2(ux, uy) * 180) / Math.PI,
    fx: box.x,
    fy: box.y,
    fs: box.size,
  });
}
