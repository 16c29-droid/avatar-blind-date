import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Heart } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Avatar } from "@/components/Avatar";
import {
  ACCESSORIES,
  DEFAULT_AVATAR,
  EYES,
  HAIR_COLORS,
  MBTI_PATTERN,
  NICKNAME_MAX,
  type AvatarConfig,
} from "@/lib/dating";
import { saveProfile } from "@/lib/dating.functions";
import { getToken, readProfile, writeProfile } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "두근아바타 — 아바타로 만나는 3분 소개팅" },
      {
        name: "description",
        content: "닉네임과 MBTI를 정하고 나만의 아바타를 꾸민 뒤, 3분 1:1 소개팅을 시작해 보세요.",
      },
      { property: "og:title", content: "두근아바타 — 아바타로 만나는 3분 소개팅" },
      {
        property: "og:description",
        content: "닉네임과 MBTI를 정하고 나만의 아바타를 꾸민 뒤, 3분 1:1 소개팅을 시작해 보세요.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const MBTI_PAIRS = [
  ["E", "I"],
  ["N", "S"],
  ["T", "F"],
  ["J", "P"],
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 font-display text-base text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "rounded-full border-2 px-4 py-2 text-sm transition-colors",
        selected
          ? "border-primary bg-primary text-primary-foreground shadow-pop"
          : "border-border bg-card text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Index() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState("");
  const [mbti, setMbti] = useState("ENFP");
  const [avatar, setAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);

  useEffect(() => {
    const saved = readProfile();
    if (!saved) return;
    setNickname(saved.nickname);
    if (MBTI_PATTERN.test(saved.mbti)) setMbti(saved.mbti);
    setAvatar(saved.avatar);
  }, []);

  const save = useServerFn(saveProfile);
  const start = useMutation({
    mutationFn: async () => {
      const profile = { nickname: nickname.trim(), mbti, avatar };
      writeProfile(profile);
      return save({ data: { token: getToken(), ...profile } });
    },
    onSuccess: () => navigate({ to: "/waiting" }),
    onError: () => toast.error("저장하지 못했어요. 잠시 후 다시 시도해 주세요."),
  });

  const setLetter = (index: number, letter: string) =>
    setMbti((prev) => prev.slice(0, index) + letter + prev.slice(index + 1));

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <header className="pt-6 text-center">
          <h1 className="inline-flex items-center gap-2 font-display text-3xl text-primary">
            <Heart className="size-6 fill-primary" aria-hidden />
            두근아바타
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">얼굴 대신 아바타로 만나는 3분 소개팅</p>
        </header>

        <div className="bg-candy mx-auto mt-4 flex size-48 items-end justify-center overflow-hidden rounded-full border-4 border-card shadow-pop">
          <Avatar config={avatar} className="size-44" />
        </div>

        <Section title="닉네임">
          <input
            aria-label="닉네임"
            value={nickname}
            maxLength={NICKNAME_MAX}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="예: 말랑복숭아"
            className="w-full rounded-2xl border-2 border-input bg-card px-4 py-3 text-base outline-hidden focus:border-primary"
          />
        </Section>

        <Section title="MBTI">
          <div className="grid grid-cols-4 gap-2">
            {MBTI_PAIRS.map((pair, index) => (
              <div key={pair[0]} className="flex overflow-hidden rounded-2xl border-2 border-border">
                {pair.map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    aria-pressed={mbti[index] === letter}
                    onClick={() => setLetter(index, letter)}
                    className={cn(
                      "flex-1 py-2.5 font-display text-lg transition-colors",
                      mbti[index] === letter
                        ? "bg-primary text-primary-foreground"
                        : "bg-card text-muted-foreground",
                    )}
                  >
                    {letter}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </Section>

        <Section title="머리색">
          <div className="flex flex-wrap gap-3">
            {HAIR_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                aria-label={`머리색 ${color.label}`}
                aria-pressed={avatar.hair === color.id}
                onClick={() => setAvatar((a) => ({ ...a, hair: color.id }))}
                style={{ backgroundColor: color.hex }}
                className={cn(
                  "size-10 rounded-full border-2 border-card outline-2 outline-offset-2 transition-transform",
                  avatar.hair === color.id ? "scale-110 outline-primary" : "outline-transparent",
                )}
              />
            ))}
          </div>
        </Section>

        <Section title="눈 모양">
          <div className="flex flex-wrap gap-2">
            {EYES.map((eye) => (
              <Chip
                key={eye.id}
                selected={avatar.eyes === eye.id}
                onClick={() => setAvatar((a) => ({ ...a, eyes: eye.id }))}
              >
                {eye.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="악세서리">
          <div className="flex flex-wrap gap-2">
            {ACCESSORIES.map((item) => (
              <Chip
                key={item.id}
                selected={avatar.accessory === item.id}
                onClick={() => setAvatar((a) => ({ ...a, accessory: item.id }))}
              >
                {item.label}
              </Chip>
            ))}
          </div>
        </Section>
      </div>

      <div className="border-t border-border bg-background px-5 py-4">
        <button
          type="button"
          disabled={nickname.trim().length === 0 || start.isPending}
          onClick={() => start.mutate()}
          className="w-full rounded-full bg-primary py-4 font-display text-xl text-primary-foreground shadow-pop transition-opacity disabled:opacity-40"
        >
          {start.isPending ? "준비 중…" : "소개팅 시작하기"}
        </button>
      </div>
    </div>
  );
}
