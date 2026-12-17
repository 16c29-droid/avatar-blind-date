import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import { CharacterAvatar } from "@/components/CharacterAvatar";
import { FacePreview } from "@/components/FacePreview";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/dating";
import { joinQueue, leaveQueue } from "@/lib/dating.functions";
import { readProfile, useToken } from "@/lib/session";
import { usePing } from "@/lib/use-ping";

export const Route = createFileRoute("/waiting")({
  head: () => ({
    meta: [
      { title: "상대를 찾는 중 — 두근아바타" },
      {
        name: "description",
        content: "소개팅 상대를 기다리는 중이에요. 두 명이 모이면 바로 시작돼요.",
      },
      { property: "og:title", content: "상대를 찾는 중 — 두근아바타" },
      { property: "og:description", content: "두 명이 모이면 1:1 소개팅이 바로 시작돼요." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Waiting,
});

function Waiting() {
  const navigate = useNavigate();
  const token = useToken();
  const [avatar, setAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);
  const [testing, setTesting] = useState(false);
  useEffect(() => {
    const profile = readProfile();
    if (profile) setAvatar(profile.avatar);
  }, []);

  const join = useServerFn(joinQueue);
  const leave = useServerFn(leaveQueue);
  // Each call also tells the queue this player is still here.
  const queue = useQuery({
    queryKey: ["queue", token],
    enabled: token !== null,
    queryFn: () => join({ data: { token: token ?? "" } }),
    refetchInterval: 3000,
    gcTime: 0,
  });
  const playerId = queue.data?.playerId ?? null;
  const roomId = queue.data?.roomId ?? null;
  const noProfile = queue.data !== undefined && playerId === null;

  usePing(playerId ? `queue:${playerId}` : null, () => void queue.refetch());

  useEffect(() => {
    if (roomId) void navigate({ to: "/room/$roomId", params: { roomId }, replace: true });
    else if (noProfile) void navigate({ to: "/", replace: true });
  }, [roomId, noProfile, navigate]);

  const cancel = useMutation({
    mutationFn: () => leave({ data: { token: token ?? "" } }),
    onSettled: () => navigate({ to: "/" }),
  });

  return (
    <div className="bg-candy flex h-full flex-col items-center justify-center px-6 text-center">
      {testing ? (
        <FacePreview config={avatar} />
      ) : (
        <div className="relative flex size-56 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-primary/25 motion-safe:animate-ping" />
          <div className="relative flex size-48 items-end justify-center overflow-hidden rounded-full border-4 border-card bg-card shadow-pop">
            <CharacterAvatar config={avatar} className="size-44" />
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setTesting((t) => !t)}
        aria-pressed={testing}
        className="mt-4 rounded-full bg-primary px-5 py-2 text-sm text-primary-foreground shadow-pop"
      >
        {testing ? "테스트 끝내기" : "카메라로 아바타 테스트하기"}
      </button>
      <h1 className="mt-6 font-display text-2xl text-foreground">두근두근, 상대를 찾는 중…</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        다른 사람이 들어오면 바로 1:1 대화방으로 이동해요.
      </p>
      {queue.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          연결이 불안정해요. 다시 시도하는 중이에요.
        </p>
      )}
      <button
        type="button"
        disabled={token === null || cancel.isPending}
        onClick={() => cancel.mutate()}
        className="mt-10 rounded-full border-2 border-border bg-card px-8 py-3 text-sm text-foreground"
      >
        대기 취소
      </button>
    </div>
  );
}
