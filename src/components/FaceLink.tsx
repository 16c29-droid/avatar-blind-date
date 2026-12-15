import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { Video, VideoOff } from "lucide-react";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  decodeExpr,
  encodeExpr,
  exprFromFace,
  lerpExpr,
  type Expr,
  type ExprStore,
} from "@/lib/expression";

// Must match the installed @mediapipe/tasks-vision version.
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const SEND_EVERY_MS = 100;
// Face detection is heavy; this leaves the page free for chat and typing.
const DETECT_EVERY_MS = 45;

type Status = "starting" | "on" | "blocked";

/**
 * Reads the front camera with MediaPipe Face Landmarker, drives `mine`, and swaps
 * expressions with the partner over a realtime broadcast. The camera picture itself
 * is never shown or sent.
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
  const [status, setStatus] = useState<Status>("starting");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let joined = false;
    let stream: MediaStream | null = null;
    let landmarker: FaceLandmarker | null = null;
    let video: HTMLVideoElement | null = null;
    let lastVideoTime = -1;
    let lastSent = 0;
    let lastDetect = 0;
    let mySmooth: Expr | null = null;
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

    const tick = () => {
      if (partnerTarget) {
        partnerShown = partnerShown ? lerpExpr(partnerShown, partnerTarget, 0.35) : partnerTarget;
        partner.set(partnerShown);
      }
      const now = performance.now();
      if (
        landmarker &&
        video &&
        video.readyState >= 2 &&
        video.currentTime !== lastVideoTime &&
        now - lastDetect >= DETECT_EVERY_MS
      ) {
        lastVideoTime = video.currentTime;
        lastDetect = now;
        const result = landmarker.detectForVideo(video, now);
        const shapes = result.faceBlendshapes[0]?.categories;
        if (shapes) {
          const raw = exprFromFace(shapes, result.facialTransformationMatrixes[0]?.data);
          mySmooth = mySmooth ? lerpExpr(mySmooth, raw, 0.6) : raw;
          mine.set(mySmooth);
          if (joined && now - lastSent >= SEND_EVERY_MS) {
            lastSent = now;
            void channel.send({
              type: "broadcast",
              event: "expr",
              payload: { v: encodeExpr(mySmooth) },
            });
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const start = async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        const element = document.createElement("video");
        element.muted = true;
        element.playsInline = true;
        element.srcObject = media;
        await element.play();

        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        const create = (delegate: "GPU" | "CPU") =>
          vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
          });
        const created = await create("GPU").catch(() => create("CPU"));
        if (cancelled) {
          created.close();
          return;
        }
        video = element;
        landmarker = created;
        setStatus("on");
      } catch (error) {
        console.warn("Face tracking unavailable", error);
        if (!cancelled) setStatus("blocked");
      }
    };
    setStatus("starting");
    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((track) => track.stop());
      landmarker?.close();
      landmarker = null;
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
