import { useEffect, useRef, useState, type CSSProperties } from "react";

import { Avatar } from "@/components/Avatar";
import type { AvatarConfig } from "@/lib/dating";
import { useExpr, type ExprStore } from "@/lib/expression";
import { cn } from "@/lib/utils";

const BUBBLE_MS = 6000;
// The avatar face is 94 of the 200 drawing units tall and is drawn 1.3x the real face.
const HEAD_SCALE = 1.3;
const HEAD_HEIGHT = (HEAD_SCALE * 200) / 94;

/** Shows a new message for a few seconds; messages already there on arrival are skipped. */
function useBubble(id: number | null, body: string) {
  const seen = useRef(id);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (id === null || id === seen.current) return;
    seen.current = id;
    setShown(body);
    const timer = setTimeout(() => setShown(null), BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [id, body]);
  return shown;
}

function Bubble({ text, className, style }: { text: string; className?: string; style?: CSSProperties }) {
  return (
    <div
      role="status"
      data-testid="speech-bubble"
      {...(style ? { style } : {})}
      className={cn(
        "absolute z-10 w-max max-w-(--bw) -translate-x-1/2 rounded-2xl bg-card px-3 py-2 text-card-foreground shadow-pop",
        "after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-8 after:border-transparent after:border-t-card",
        className,
      )}
    >
      <span className="line-clamp-3 break-words">{text}</span>
    </div>
  );
}

/**
 * One person on screen. With a camera stream and a tracked face it shows the video with
 * the avatar head laid over the face; otherwise the whole avatar.
 */
export function FaceView({
  store,
  config,
  stream,
  variant,
  bubbleId,
  bubbleBody,
}: {
  store: ExprStore;
  config: AvatarConfig;
  stream: MediaStream | null;
  variant: "stage" | "tile";
  bubbleId: number | null;
  bubbleBody: string;
}) {
  const expr = useExpr(store);
  const bubble = useBubble(bubbleId, bubbleBody);
  const videoRef = useRef<HTMLVideoElement>(null);
  const masked = stream !== null && expr !== null;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => undefined);
  }, [stream]);

  const stage = variant === "stage";
  return (
    <div
      data-mode={masked ? "video" : "avatar"}
      className={cn(
        "relative size-full overflow-hidden [container-type:size]",
        stage
          ? "text-base [--bh:6.5rem] [--bw:17rem]"
          : "text-xs [--bh:3.75rem] [--bw:6.5rem] md:[--bw:10rem]",
      )}
    >
      {stream && (
        // A 4:3 box that covers the frame, so face positions map straight onto it.
        <div
          className={cn(
            "absolute top-1/2 left-1/2 aspect-[4/3] w-[max(100%,133.34cqh)] -translate-x-1/2 -translate-y-1/2",
            !masked && "invisible",
          )}
        >
          <video ref={videoRef} muted playsInline autoPlay className="size-full object-cover" />
          {expr && (
            <Avatar
              mask
              config={config}
              expr={expr}
              className="absolute aspect-square"
              style={{
                left: `${expr.fx * 100}%`,
                top: `${expr.fy * 100}%`,
                height: `${expr.fs * HEAD_HEIGHT * 100}%`,
                transform: "translate(-50%, -47.5%)",
              }}
            />
          )}
          {expr && bubble && (
            <Bubble
              text={bubble}
              style={{
                // Above the head, but never outside the visible part of the frame.
                left: `clamp(calc(50% - 50cqw + var(--bw) / 2 + 0.25rem), ${expr.fx * 100}%, calc(50% + 50cqw - var(--bw) / 2 - 0.25rem))`,
                bottom: `min(calc(${(1 - (expr.fy - expr.fs * 0.85)) * 100}% + 10px), calc(50% + 50cqh - var(--bh)))`,
              }}
            />
          )}
        </div>
      )}
      {!masked && (
        <div className="flex size-full items-end justify-center">
          <div
            className={cn(
              "relative aspect-square",
              stage ? "h-[88%] max-h-[640px]" : "h-[86%]",
            )}
          >
            <Avatar config={config} expr={expr} className="size-full" />
            {bubble && <Bubble text={bubble} className="bottom-[79%] left-1/2" />}
          </div>
        </div>
      )}
    </div>
  );
}
