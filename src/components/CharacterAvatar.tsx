import { Avatar, LiveAvatar } from "@/components/Avatar";
import { Live2DAvatar, LiveLive2DAvatar } from "@/components/Live2DAvatar";
import type { AvatarConfig } from "@/lib/dating";
import type { ExprStore } from "@/lib/expression";
import { useLive2DAvailable } from "@/lib/live2d-availability";
import { live2dModel } from "@/lib/live2d-models";
import { cn } from "@/lib/utils";

const idle = () => null;

/**
 * Shows whichever character a profile picked: the SVG avatar or a Live2D model.
 * With `store` it follows a live face (see FaceLink); without, it idles.
 * Live2D fills its box, so give it a size; the SVG keeps its square viewBox.
 * Where the model's files are not served (see live2d-availability), the SVG avatar
 * built from the same profile stands in.
 */
export function CharacterAvatar({
  config,
  store,
  className,
}: {
  config: AvatarConfig;
  store?: ExprStore;
  className?: string;
}) {
  const picked = live2dModel(config.character);
  const available = useLive2DAvailable(picked);
  const model = available === false ? null : picked;
  if (model) {
    return store ? (
      <LiveLive2DAvatar store={store} model={model} className={cn("aspect-square", className)} />
    ) : (
      <Live2DAvatar getExpr={idle} model={model} className={cn("aspect-square", className)} />
    );
  }
  const rest = className ? { className } : {};
  return store ? (
    <LiveAvatar store={store} config={config} {...rest} />
  ) : (
    <Avatar config={config} {...rest} />
  );
}

/** One line crediting the Live2D model's creators, as both models' terms ask. */
export function CharacterCredit({
  config,
  className,
}: {
  config: AvatarConfig;
  className?: string;
}) {
  const model = live2dModel(config.character);
  if (!model) return null;
  return (
    <p className={cn("text-[11px] text-muted-foreground", className)}>Live2D · {model.credit}</p>
  );
}
