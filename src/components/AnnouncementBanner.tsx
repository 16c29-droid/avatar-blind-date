import { Megaphone, X } from "lucide-react";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

type Announcement = { id: string; text: string; expires: number };

/**
 * Notices from the booth's admin page (local-server/admin.ts), sent as a realtime
 * broadcast on the "announce" channel. The admin page repeats an active notice every
 * few seconds with its remaining time, so pages opened later see it too.
 */
export function AnnouncementBanner() {
  const [notice, setNotice] = useState<Announcement | null>(null);
  const [closedId, setClosedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const channel = supabase
      .channel("announce")
      .on("broadcast", { event: "announce" }, (message) => {
        const p = message["payload"] as { id?: unknown; text?: unknown; ttl?: unknown } | undefined;
        if (!p || typeof p.id !== "string" || typeof p.text !== "string") return;
        if (!p.text.trim()) {
          setNotice(null);
          return;
        }
        const ttl = typeof p.ttl === "number" ? p.ttl : 15;
        setNotice({ id: p.id, text: p.text.slice(0, 300), expires: Date.now() + ttl * 1000 });
      })
      .subscribe();
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(tick);
      void supabase.removeChannel(channel);
    };
  }, []);

  if (!notice || notice.expires < now || notice.id === closedId) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-md items-start gap-2 rounded-2xl bg-foreground px-4 py-3 text-sm text-background shadow-pop"
    >
      <Megaphone className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 break-words whitespace-pre-wrap">{notice.text}</p>
      <button
        type="button"
        aria-label="공지 닫기"
        onClick={() => setClosedId(notice.id)}
        className="-m-1 shrink-0 rounded-full p-1"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
