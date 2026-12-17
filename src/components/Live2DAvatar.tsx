import { useEffect, useRef, useState } from "react";

import type { Expr, ExprStore } from "@/lib/expression";
import { ActionPlayer, type ActionStore, type ParamModel } from "@/lib/live2d-actions";
import type { Live2DFrame, Live2DModelDef } from "@/lib/live2d-models";

// Everything under public/live2d stays out of git (see public/live2d/README.md). The
// renderer is a patched pixi-live2d-display build (multiply/screen colours, batched
// geometry upload), loaded as globals.
const SCRIPTS = [
  "/live2d/vendor/live2dcubismcore.min.js",
  "/live2d/vendor/pixi.min.js",
  "/live2d/vendor/cubism4.patched.js",
];
// Faces update about 15-20 times a second, so 30 frames is plenty and saves phones.
const MAX_FPS = 30;

type InternalModel = {
  width: number;
  height: number;
  coreModel: CoreModel;
  eyeBlink?: unknown;
  on: (event: "beforeMotionUpdate" | "afterMotionUpdate", listener: () => void) => void;
};
type Model = {
  internalModel: InternalModel;
  scale: { set: (v: number) => void };
  x: number;
  y: number;
  destroy: () => void;
};
type Renderer = {
  screen: { width: number; height: number };
  on: (event: "resize", listener: () => void) => void;
};
type App = {
  view: HTMLCanvasElement;
  stage: { addChild: (child: Model) => void };
  renderer: Renderer;
  ticker: { maxFPS: number };
  destroy: (removeView: boolean, options: { children: boolean }) => void;
};
type PixiGlobal = {
  Application: new (options: Record<string, unknown>) => App;
  Ticker: unknown;
  live2d: {
    Live2DModel: {
      registerTicker: (ticker: unknown) => void;
      from: (url: string, options: Record<string, unknown>) => Promise<Model>;
    };
  };
};

let scriptsPromise: Promise<PixiGlobal> | null = null;
function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`${src} failed to load`));
    document.head.appendChild(script);
  });
}
function loadLive2D(): Promise<PixiGlobal> {
  scriptsPromise ??= (async () => {
    for (const src of SCRIPTS) await loadScript(src);
    const PIXI = (window as unknown as { PIXI: PixiGlobal }).PIXI;
    PIXI.live2d.Live2DModel.registerTicker(PIXI.Ticker);
    return PIXI;
  })().catch((error: unknown) => {
    scriptsPromise = null;
    throw error;
  });
  return scriptsPromise;
}

type CoreModel = ParamModel & {
  setParameterValueById: (id: string, value: number, weight?: number) => void;
};

const NO_ACTIONS: readonly string[] = [];
const noActions = () => NO_ACTIONS;

type Status = "loading" | "ready" | "error";

/** A Live2D avatar driven by an expression getter (null = idle animation only). */
export function Live2DAvatar({
  model: def,
  getExpr,
  getActions = noActions,
  frame,
  className,
}: {
  model: Live2DModelDef;
  getExpr: () => Expr | null;
  /** Active expression and pose ids (see live2d-actions). */
  getActions?: () => readonly string[];
  /** Defaults to the model's face close-up. */
  frame?: Live2DFrame;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const getExprRef = useRef(getExpr);
  getExprRef.current = getExpr;
  const getActionsRef = useRef(getActions);
  getActionsRef.current = getActions;
  // Changing the frame only refits the loaded model; it is not loaded again.
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const refit = useRef<() => void>(() => {});
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let cleanup = () => {};

    const start = async () => {
      const PIXI = await loadLive2D();
      if (cancelled) return;

      const app = new PIXI.Application({
        backgroundAlpha: 0,
        antialias: false,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        resizeTo: el,
      });
      el.appendChild(app.view);
      app.view.style.width = "100%";
      app.view.style.height = "100%";
      app.ticker.maxFPS = MAX_FPS;
      cleanup = () => app.destroy(true, { children: true });

      const model = await PIXI.live2d.Live2DModel.from(def.url, { autoInteract: false });
      if (cancelled) {
        model.destroy();
        return;
      }
      app.stage.addChild(model);
      const internal = model.internalModel;
      const naturalBlink = internal.eyeBlink;
      const actions = new ActionPlayer(internal.coreModel, def.dir, def.actions);
      internal.on("beforeMotionUpdate", () => actions.reset());

      internal.on("afterMotionUpdate", () => {
        const expr = getExprRef.current();
        // Let the model blink by itself only when nobody is driving it.
        internal.eyeBlink = expr ? undefined : naturalBlink;
        const set = (id: string, v: number) => internal.coreModel.setParameterValueById(id, v);
        for (const [id, v] of Object.entries(def.fixed ?? {})) set(id, v);
        if (expr) def.drive(set, expr);
        const now = performance.now() / 1000;
        actions.setActive(getActionsRef.current(), now);
        actions.apply(now);
      });

      const fit = () => {
        const w = app.renderer.screen.width;
        const h = app.renderer.screen.height;
        const mw = internal.width;
        const mh = internal.height;
        const view = frameRef.current ?? def.face;
        // The frame is a square of the model; it fits the box's shorter side. A tall box
        // keeps it near the top and shows more of the body below.
        const side = Math.min(w, h);
        const scale = side / (mh * view.height);
        const top = (h - side) * (h > w ? 0.2 : 0.5);
        model.scale.set(scale);
        model.x = (w - mw * scale) / 2;
        model.y = top + side / 2 - mh * view.centerY * scale;
      };
      fit();
      refit.current = fit;
      app.renderer.on("resize", fit);
      setStatus("ready");
    };

    start().catch((error) => {
      console.warn("Live2D avatar unavailable", error);
      if (!cancelled) setStatus("error");
    });

    return () => {
      cancelled = true;
      refit.current = () => {};
      cleanup();
    };
  }, [def]);

  useEffect(() => {
    refit.current();
  }, [frame]);

  return (
    <div
      ref={host}
      className={`relative overflow-hidden ${className ?? ""}`}
      role="img"
      aria-label="Live2D 아바타"
      data-status={status}
    >
      {status !== "ready" && (
        <span className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">
          {status === "loading" ? "아바타 불러오는 중…" : "아바타를 불러오지 못했어요"}
        </span>
      )}
    </div>
  );
}

/** Live2D avatar that follows a live expression store (see FaceLink). */
export function LiveLive2DAvatar({
  store,
  actions,
  ...rest
}: {
  store: ExprStore;
  actions?: ActionStore;
  model: Live2DModelDef;
  frame?: Live2DFrame;
  className?: string;
}) {
  // Reads the stores on every model frame; no React re-render per expression.
  return (
    <Live2DAvatar getExpr={store.get} {...(actions ? { getActions: actions.get } : {})} {...rest} />
  );
}
