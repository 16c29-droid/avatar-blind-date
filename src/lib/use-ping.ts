import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Joins a data-free realtime topic and calls onPing for each ping and each (re)connect. */
export function usePing(topic: string | null, onPing: () => void) {
  useEffect(() => {
    if (!topic) return;
    const channel = supabase
      .channel(topic)
      .on("broadcast", { event: "ping" }, () => onPing())
      .subscribe((status) => {
        if (status === "SUBSCRIBED") onPing();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
    // onPing is intentionally left out: callers pass a fresh closure each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic]);
}
