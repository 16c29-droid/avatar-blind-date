import { Video, VideoOff } from "lucide-react";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { decodeExpr, encodeExpr, lerpExpr, type Expr, type ExprStore } from "@/lib/expression";
import { startFaceTracker, type TrackerStatus } from "@/lib/face-tracker";

const SEND_EVERY_MS = 100;

/**
 * Reads the front camera (see face-tracker), drives `mine`, and swaps expressions
 * with the partner over a realtime broadcast. The camera picture itself is never
 * shown or sent.
 */
export function FaceLink({
  roomId,
  mine,
  partner,
}: {
  roomId: string;
  mine: ExprStore;
  partner: ExprStore;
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
      .subscribe((state) => {
        joined = state === "SUBSCRIBED";
      });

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
      void supabase.removeChannel(channel);
      mine.set(null);
      partner.set(null);
    };
  }, [roomId, mine, partner, attempt]);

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
