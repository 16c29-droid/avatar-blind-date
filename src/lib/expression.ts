import { useSyncExternalStore } from "react";

/** A face pose, mirrored like a selfie: blinkL is the eye on the viewer's left. */
export type Expr = {
  blinkL: number; // 0 open .. 1 closed
  blinkR: number;
  mouth: number; // 0 closed .. 1 wide open
  smile: number; // 0 .. 1
  yaw: number; // -1 looks to screen left .. 1 screen right
  pitch: number; // -1 looks down .. 1 looks up
  roll: number; // degrees, clockwise on screen
};

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export function clampExpr(e: Expr): Expr {
  return {
    blinkL: clamp(e.blinkL),
    blinkR: clamp(e.blinkR),
    mouth: clamp(e.mouth),
    smile: clamp(e.smile),
    yaw: clamp(e.yaw, -1, 1),
    pitch: clamp(e.pitch, -1, 1),
    roll: clamp(e.roll, -30, 30),
  };
}

export function lerpExpr(from: Expr, to: Expr, t: number): Expr {
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    blinkL: mix(from.blinkL, to.blinkL),
    blinkR: mix(from.blinkR, to.blinkR),
    mouth: mix(from.mouth, to.mouth),
    smile: mix(from.smile, to.smile),
    yaw: mix(from.yaw, to.yaw),
    pitch: mix(from.pitch, to.pitch),
    roll: mix(from.roll, to.roll),
  };
}

/** Compact wire format: only these seven numbers ever leave the device. */
export function encodeExpr(e: Expr): number[] {
  const r = (v: number) => Math.round(v * 100) / 100;
  return [r(e.blinkL), r(e.blinkR), r(e.mouth), r(e.smile), r(e.yaw), r(e.pitch), r(e.roll)];
}

export function decodeExpr(value: unknown): Expr | null {
  if (!Array.isArray(value) || value.length !== 7) return null;
  const n = value.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : NaN));
  if (n.some(Number.isNaN)) return null;
  return clampExpr({
    blinkL: n[0] ?? 0,
    blinkR: n[1] ?? 0,
    mouth: n[2] ?? 0,
    smile: n[3] ?? 0,
    yaw: n[4] ?? 0,
    pitch: n[5] ?? 0,
    roll: n[6] ?? 0,
  });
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

/** Turns MediaPipe Face Landmarker output (unmirrored camera image) into a mirrored Expr. */
export function exprFromFace(categories: Category[], matrix: ArrayLike<number> | undefined): Expr {
  const score = (name: string) => categories.find((c) => c.categoryName === name)?.score ?? 0;
  const blink = (name: string) => clamp((score(name) - 0.15) / 0.45);
  // Column-major 4x4: columns 1 and 2 are the face's up and forward axes in camera space (y up).
  const fx = matrix?.[8] ?? 0;
  const fy = matrix?.[9] ?? 0;
  const fz = matrix?.[10] ?? 1;
  const ux = matrix?.[4] ?? 0;
  const uy = matrix?.[5] ?? 1;
  return clampExpr({
    blinkL: blink("eyeBlinkLeft"),
    blinkR: blink("eyeBlinkRight"),
    mouth: score("jawOpen") / 0.6,
    smile: (score("mouthSmileLeft") + score("mouthSmileRight")) / 2 / 0.7,
    // Mirrored, so image right becomes screen left. About 35 degrees is a full turn.
    yaw: -Math.atan2(fx, fz) / 0.6,
    pitch: Math.atan2(fy, fz) / 0.5,
    roll: (-Math.atan2(ux, uy) * 180) / Math.PI,
  });
}
