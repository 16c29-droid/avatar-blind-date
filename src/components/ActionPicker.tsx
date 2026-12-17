import { Sparkles } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ACTION_CATEGORIES, toggleAction, type ActionStore } from "@/lib/live2d-actions";
import type { Live2DModelDef } from "@/lib/live2d-models";
import { cn } from "@/lib/utils";

/** The built-in expressions and poses of the player's own Live2D character. */
export function ActionPicker({
  model,
  store,
  className,
}: {
  model: Live2DModelDef;
  store: ActionStore;
  className?: string;
}) {
  const active = useSyncExternalStore(store.subscribe, store.get, store.get);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-lg ring-2 ring-white/80",
            className,
          )}
        >
          <Sparkles className="size-4" aria-hidden />
          표정·동작{active.length > 0 && ` ${active.length}`}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 rounded-2xl p-3" align="end" side="top">
        {ACTION_CATEGORIES.map((cat) => {
          const list = model.actions.filter((a) => a.category === cat.id);
          if (!list.length) return null;
          return (
            <section key={cat.id} className="mb-2.5 last:mb-0">
              <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">{cat.label}</h3>
              <div className="flex flex-wrap gap-1.5">
                {list.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={active.includes(a.id)}
                    onClick={() => store.set(toggleAction(model.actions, active, a.id))}
                    className="rounded-full border border-border px-2.5 py-1 text-xs text-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
        <button
          type="button"
          disabled={active.length === 0}
          onClick={() => store.set([])}
          className="mt-1 w-full rounded-full bg-muted py-1.5 text-xs text-foreground disabled:opacity-40"
        >
          모두 끄기
        </button>
      </PopoverContent>
    </Popover>
  );
}
