import { setAvatarView, useAvatarView } from "@/lib/avatar-view";
import type { AvatarView } from "@/lib/live2d-models";
import { cn } from "@/lib/utils";

const OPTIONS: { id: AvatarView; label: string }[] = [
  { id: "face", label: "얼굴만" },
  { id: "upper", label: "상체까지" },
];

/** Switches Live2D characters between the face close-up and head to waist. */
export function AvatarViewToggle({ className }: { className?: string }) {
  const view = useAvatarView();
  return (
    <div
      role="group"
      aria-label="아바타 보기"
      className={cn("inline-flex rounded-full bg-background/90 p-0.5 text-xs", className)}
    >
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={view === o.id}
          onClick={() => setAvatarView(o.id)}
          className="rounded-full px-3 py-1.5 text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
