import { z } from "zod";

export const HAIR_COLORS = [
  { id: "black", label: "검정", hex: "#3a2f3a" },
  { id: "brown", label: "갈색", hex: "#8a5a3c" },
  { id: "blonde", label: "금발", hex: "#f2c14e" },
  { id: "pink", label: "분홍", hex: "#ff8fb8" },
  { id: "blue", label: "하늘", hex: "#6fb7f2" },
  { id: "purple", label: "보라", hex: "#a58bf0" },
  { id: "mint", label: "민트", hex: "#6fd6b8" },
  { id: "white", label: "은발", hex: "#e8e6f0" },
] as const;

export const HAIR_STYLES = [
  { id: "short", label: "짧은 머리" },
  { id: "bob", label: "단발" },
  { id: "long", label: "긴 머리" },
  { id: "ponytail", label: "포니테일" },
  { id: "curly", label: "곱슬머리" },
  { id: "bun", label: "올림머리" },
] as const;

export const SKIN_TONES = [
  { id: "fair", label: "밝은 톤", hex: "#ffe3d3" },
  { id: "light", label: "살구 톤", hex: "#f7cfb0" },
  { id: "tan", label: "황갈 톤", hex: "#e2ad85" },
  { id: "deep", label: "짙은 톤", hex: "#b57a55" },
] as const;

export const ACCESSORIES = [
  { id: "none", label: "없음" },
  { id: "cat", label: "고양이 귀" },
  { id: "glasses", label: "안경" },
  { id: "ribbon", label: "리본" },
  { id: "headphones", label: "헤드폰" },
  { id: "crown", label: "왕관" },
  { id: "earrings", label: "귀걸이" },
] as const;

// Eyes, brows and mouth are not chosen: they follow the live expression.
// Defaults keep avatars saved before style and skin existed valid.
export const avatarSchema = z.object({
  hair: z.enum(["black", "brown", "blonde", "pink", "blue", "purple", "mint", "white"]),
  style: z.enum(["short", "bob", "long", "ponytail", "curly", "bun"]).default("bob"),
  skin: z.enum(["fair", "light", "tan", "deep"]).default("fair"),
  accessory: z.enum(["none", "cat", "glasses", "ribbon", "headphones", "crown", "earrings"]),
});
export type AvatarConfig = z.infer<typeof avatarSchema>;
export const DEFAULT_AVATAR: AvatarConfig = {
  hair: "brown",
  style: "bob",
  skin: "fair",
  accessory: "none",
};

export const MBTI_PATTERN = /^[EI][NS][TF][JP]$/;
export const INSTA_PATTERN = /^[A-Za-z0-9._]{1,30}$/;
export const NICKNAME_MAX = 12;

export type Choice = "o" | "x";
export type DateOutcome = "pending" | "matched" | "ended";

/** One X ends the date; the date is a match only when both chose O. */
export function dateOutcome(a: Choice | null, b: Choice | null): DateOutcome {
  if (a === "x" || b === "x") return "ended";
  if (a === "o" && b === "o") return "matched";
  return "pending";
}

export type Person = { nickname: string; mbti: string; avatar: AvatarConfig };
export type RoomView = {
  status: "chat" | "matched" | "ended";
  endsAt: string;
  now: number;
  me: Person;
  partner: Person;
  myChoice: Choice | null;
  messages: { id: number; mine: boolean; body: string }[];
  reveal: {
    mySelfie: string | null;
    partnerSelfie: string | null;
    partnerReady: boolean;
    myInsta: string | null;
    partnerInsta: string | null;
  } | null;
};
