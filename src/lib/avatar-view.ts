import { useSyncExternalStore } from "react";

import type { AvatarView } from "./live2d-models";

// The player's choice of face close-up or upper body, kept on this device so the
// waiting-room preview and the date use the same one.
const KEY = "avatar-view";
const listeners = new Set<() => void>();

function read(): AvatarView {
  try {
    return localStorage.getItem(KEY) === "upper" ? "upper" : "face";
  } catch {
    return "face";
  }
}

export function setAvatarView(view: AvatarView) {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // Private mode without storage: the choice lasts until the page closes.
  }
  current = view;
  for (const listener of listeners) listener();
}

let current: AvatarView | null = null;

export function useAvatarView(): AvatarView {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (current ??= read()),
    () => "face",
  );
}
