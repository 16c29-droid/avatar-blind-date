import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { LiveAvatar } from "@/components/Avatar";
import { LiveLive2DAvatar } from "@/components/Live2DAvatar";
import { DEFAULT_AVATAR } from "@/lib/dating";
import { createExprStore, useExpr, type Expr } from "@/lib/expression";
import { startFaceTracker, type TrackerStatus } from "@/lib/face-tracker";
import { createActionStore, toggleAction } from "@/lib/live2d-actions";
import { FRAME_FULL, LIVE2D_MODELS } from "@/lib/live2d-models";

const VIEWS = [
  { id: "face", label: "얼굴만" },
  { id: "upper", label: "상체까지" },
  { id: "full", label: "전신" },
] as const;

// Local test bench: camera → expression → SVG and Live2D avatars. Nothing is sent anywhere.
export const Route = createFileRoute("/face-test")({
  head: () => ({ meta: [{ title: "표정 인식 테스트" }, { name: "robots", content: "noindex" }] }),
  component: FaceTest,
});

const LABELS: Record<keyof Expr, string> = {
  blinkL: "왼눈 감음",
  blinkR: "오른눈 감음",
  mouth: "입 벌림",
  smile: "미소",
  yaw: "좌우",
  pitch: "상하",
  roll: "기울기(°)",
};

function FaceTest() {
  const store = useMemo(createExprStore, []);
  const expr = useExpr(store);
  const [status, setStatus] = useState<TrackerStatus>("starting");
  const [fps, setFps] = useState(0);
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("face");
  const [modelIndex, setModelIndex] = useState(0);
  const model = LIVE2D_MODELS[modelIndex] ?? LIVE2D_MODELS[0];
  const actions = useMemo(createActionStore, []);
  const active = useSyncExternalStore(actions.subscribe, actions.get, actions.get);

  useEffect(() => {
    let count = 0;
    let since = performance.now();
    const stop = startFaceTracker({
      onStatus: setStatus,
      onExpr: (e, now) => {
        store.set(e);
        count += 1;
        if (now - since >= 1000) {
          setFps(Math.round((count * 1000) / (now - since)));
          count = 0;
          since = now;
        }
      },
    });
    return () => {
      stop();
      store.set(null);
    };
  }, [store]);

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold">표정 인식 테스트</h1>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs" data-testid="status">
          {status === "on"
            ? `인식 중 · ${fps}회/초`
            : status === "starting"
              ? "카메라 준비 중…"
              : "카메라 차단됨"}
        </span>
        {LIVE2D_MODELS.map((m, i) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              actions.set([]);
              setModelIndex(i);
            }}
            aria-pressed={i === modelIndex}
            className="rounded-full border px-3 py-1 text-xs aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {m.label}
          </button>
        ))}
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            aria-pressed={v.id === view}
            className="rounded-full border px-3 py-1 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {v.label}
          </button>
        ))}
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <figure className="rounded-2xl bg-card p-3 shadow">
          <LiveLive2DAvatar
            key={model.id}
            store={store}
            actions={actions}
            model={model}
            frame={view === "full" ? FRAME_FULL : view === "upper" ? model.upper : model.face}
            className="aspect-square w-full rounded-xl bg-gradient-to-b from-pink-100 to-violet-100"
          />
          <figcaption className="mt-2 text-xs text-muted-foreground">
            Live2D · {model.credit}
          </figcaption>
        </figure>
        <figure className="rounded-2xl bg-card p-3 shadow">
          <LiveAvatar store={store} config={DEFAULT_AVATAR} className="aspect-square w-full" />
          <figcaption className="mt-2 text-xs text-muted-foreground">기존 SVG 아바타</figcaption>
        </figure>
      </div>

      <div className="flex flex-wrap gap-1.5" data-testid="actions">
        {model.actions.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={active.includes(a.id)}
            onClick={() => actions.set(toggleAction(model.actions, active, a.id))}
            className="rounded-full border px-2.5 py-1 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {a.label}
          </button>
        ))}
      </div>

      <dl
        className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm sm:grid-cols-4"
        data-testid="expr"
      >
        {(Object.keys(LABELS) as (keyof Expr)[]).map((key) => (
          <div key={key} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{LABELS[key]}</dt>
            <dd>{expr ? expr[key].toFixed(2) : "—"}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
