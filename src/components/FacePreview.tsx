import { Video, VideoOff } from "lucide-react";
import { useEffect, useState } from "react";

import { ActionPicker } from "@/components/ActionPicker";
import { AvatarViewToggle } from "@/components/AvatarViewToggle";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { useAvatarView } from "@/lib/avatar-view";
import type { AvatarConfig } from "@/lib/dating";
import { createExprStore } from "@/lib/expression";
import { startFaceTracker, type TrackerStatus } from "@/lib/face-tracker";
import { createActionStore } from "@/lib/live2d-actions";
import { live2dModel } from "@/lib/live2d-models";

const FACE_LOST_MS = 1000;

/**
 * Waiting-room rehearsal: the player's own character follows their camera, so they
 * can see it work (and grant the camera) before the date starts. Nothing is sent.
 */
export function FacePreview({ config }: { config: AvatarConfig }) {
  const [store] = useState(createExprStore);
  const [actions] = useState(createActionStore);
  const model = live2dModel(config.character);
  const [status, setStatus] = useState<TrackerStatus>("starting");
  const [attempt, setAttempt] = useState(0);
  const [faceSeen, setFaceSeen] = useState(false);
  const view = useAvatarView();

  useEffect(() => {
    let last = 0;
    const stop = startFaceTracker({
      onStatus: setStatus,
      onExpr: (expr, now) => {
        store.set(expr);
        last = now;
      },
    });
    const check = window.setInterval(() => {
      setFaceSeen(performance.now() - last < FACE_LOST_MS);
    }, 300);
    return () => {
      stop();
      window.clearInterval(check);
      store.set(null);
    };
  }, [store, attempt]);

  const message =
    status === "blocked"
      ? "카메라를 쓸 수 없어요. 권한을 허용한 뒤 다시 눌러 주세요."
      : status === "starting"
        ? "카메라 준비 중…"
        : faceSeen
          ? "표정 인식 중! 고개를 돌리거나 웃어 보세요."
          : "얼굴이 안 보여요. 화면을 정면으로 봐 주세요.";

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="bg-candy relative flex h-64 w-56 items-end justify-center overflow-hidden rounded-3xl border-4 border-card shadow-pop">
        <CharacterAvatar
          store={store}
          actions={actions}
          config={config}
          view={view}
          className="h-full w-full"
        />
      </div>
      <p
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
        data-testid="preview-status"
      >
        {status === "blocked" ? (
          <VideoOff className="size-4" aria-hidden />
        ) : (
          <Video className="size-4" aria-hidden />
        )}
        {message}
      </p>
      <div className="flex items-center gap-2">
        {model && <AvatarViewToggle className="bg-card shadow" />}
        {model && model.actions.length > 0 && <ActionPicker model={model} store={actions} />}
        {status === "blocked" && (
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="rounded-full bg-primary px-3 py-1.5 text-xs text-primary-foreground"
          >
            다시 시도
          </button>
        )}
      </div>
    </div>
  );
}
