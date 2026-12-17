import { Video, VideoOff } from "lucide-react";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { decodeExpr, encodeExpr, lerpExpr, type Expr, type ExprStore } from "@/lib/expression";
import { startFaceTracker, type TrackerStatus } from "@/lib/face-tracker";
import { cleanActions, type ActionStore, type Live2DAction } from "@/lib/live2d-actions";

const SEND_EVERY_MS = 100;
// Actions go out when they change and again now and then, for a partner who joined late.
const ACTIONS_RESEND_MS = 3000;
const NO_ACTIONS: readonly Live2DAction[] = [];

/**
 * Reads the front camera (see face-tracker), drives `mine`, and swaps expressions
 * with the partner over a realtime broadcast, along with the expressions and poses
 * each player switched on. The camera picture itself is never shown or sent.
 */
export function FaceLink({
  roomId,
  mine,
  partner,
  myActions,
  partnerActions,
  partnerActionList = NO_ACTIONS,
}: {
  roomId: string;
  mine: ExprStore;
  partner: ExprStore;
  myActions?: ActionStore;
  partnerActions?: ActionStore;
  /** What the partner's character can do; anything else received is ignored. */
  partnerActionList?: readonly Live2DAction[];
}) {
  const [status, setStatus] = useState<TrackerStatus>("starting");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let joined = false;
    let lastSent = 0;
    let partnerTarget: Expr | null = null;
    let partnerShown: Expr | null = null;

    const channel = supabase
      .channel(`face:${roomId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "expr" }, (message) => {
        const payload: unknown = message["payload"];
        const values =
          payload && typeof payload === "object" ? (payload as Record<string, unknown>)["v"] : null;
        const expr = decodeExpr(values);
        if (expr) partnerTarget = expr;
      })
      .on("broadcast", { event: "actions" }, (message) => {
        const payload: unknown = message["payload"];
        const ids =
          payload && typeof payload === "object" ? (payload as Record<string, unknown>)["a"] : null;
        partnerActions?.set(cleanActions(partnerActionList, ids));
      })
      .subscribe((state) => {
        joined = state === "SUBSCRIBED";
        if (joined) sendActions();
      });

    function sendActions() {
      if (!joined || !myActions) return;
      void channel.send({ type: "broadcast", event: "actions", payload: { a: myActions.get() } });
    }
    const unsubscribeActions = myActions?.subscribe(sendActions);
    const resend = window.setInterval(sendActions, ACTIONS_RESEND_MS);

    const stop = startFaceTracker({
      onStatus: setStatus,
      onFrame: () => {
        if (!partnerTarget) return;
        partnerShown = partnerShown ? lerpExpr(partnerShown, partnerTarget, 0.35) : partnerTarget;
        partner.set(partnerShown);
      },
      onExpr: (expr, now) => {
        mine.set(expr);
        if (joined && now - lastSent >= SEND_EVERY_MS) {
          lastSent = now;
          void channel.send({ type: "broadcast", event: "expr", payload: { v: encodeExpr(expr) } });
        }
      },
    });

    return () => {
      stop();
      unsubscribeActions?.();
      window.clearInterval(resend);
      void supabase.removeChannel(channel);
      mine.set(null);
      partner.set(null);
      partnerActions?.set([]);
    };
  }, [roomId, mine, partner, myActions, partnerActions, partnerActionList, attempt]);

  if (status === "blocked") {
    return (
      <button
        type="button"
        onClick={() => setAttempt((n) => n + 1)}
        className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs text-primary-foreground"
      >
        <VideoOff className="size-3.5" aria-hidden /> 카메라 켜기
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-background/85 px-2.5 py-1 text-xs text-foreground">
      <Video className="size-3.5" aria-hidden />
      {status === "on" ? "표정 인식 중" : "카메라 준비 중…"}
    </span>
  );
}
