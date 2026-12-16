import { useEffect, useState } from "react";

import { LIVE2D_MODELS, type Live2DModelDef } from "./live2d-models";

// public/live2d is git-ignored and built per machine (scripts/setup-live2d.py), so a
// deployment may have no models at all. Each model is checked once per page load.
const checks = new Map<string, Promise<boolean>>();

function check(def: Live2DModelDef): Promise<boolean> {
  let pending = checks.get(def.id);
  if (!pending) {
    pending = fetch(def.url)
      .then(async (res) => {
        if (!res.ok) return false;
        const json: unknown = await res.json();
        return typeof json === "object" && json !== null && "FileReferences" in json;
      })
      .catch(() => false);
    checks.set(def.id, pending);
  }
  return pending;
}

/** Whether each Live2D model's files are served here; null while still checking. */
export function useLive2DAvailability(): Record<string, boolean | null> {
  const [state, setState] = useState<Record<string, boolean | null>>(() =>
    Object.fromEntries(LIVE2D_MODELS.map((m) => [m.id, null])),
  );
  useEffect(() => {
    let cancelled = false;
    for (const def of LIVE2D_MODELS) {
      void check(def).then((ok) => {
        if (!cancelled) setState((s) => ({ ...s, [def.id]: ok }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

/** Whether one model is served here; null while checking or when there is no model. */
export function useLive2DAvailable(def: Live2DModelDef | null): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!def) return;
    let cancelled = false;
    void check(def).then((result) => {
      if (!cancelled) setOk(result);
    });
    return () => {
      cancelled = true;
    };
  }, [def]);
  return def ? ok : null;
}
