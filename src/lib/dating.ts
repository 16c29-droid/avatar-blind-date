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

export const EYES = [
  { id: "round", label: "동글" },
  { id: "sparkle", label: "반짝" },
  { id: "smile", label: "웃는 눈" },
  { id: "wink", label: "윙크" },
  { id: "sleepy", label: "졸린 눈" },
] as const;

export const ACCESSORIES = [
  { id: "none", label: "없음" },
  { id: "cat", label: "고양이 귀" },
  { id: "glasses", label: "안경" },
  { id: "ribbon", label: "리본" },
  { id: "headphones", label: "헤드폰" },
  { id: "crown", label: "왕관" },
] as const;

/** "svg" is the hand-made avatar below; the others are Live2D models (src/lib/live2d-models.ts). */
export const CHARACTERS = [
  { id: "svg", label: "직접 꾸미기" },
  { id: "dafeiyu", label: "DeepSeek짱" },
  { id: "miku", label: "미쿠" },
  { id: "mikupro", label: "하츠네 미쿠" },
] as const;
export type CharacterId = (typeof CHARACTERS)[number]["id"];

export const avatarSchema = z.object({
  // Profiles saved before characters existed have no field: they are the SVG avatar.
  character: z.enum(["svg", "dafeiyu", "miku", "mikupro"]).default("svg"),
  hair: z.enum(["black", "brown", "blonde", "pink", "blue", "purple", "mint", "white"]),
  eyes: z.enum(["round", "sparkle", "smile", "wink", "sleepy"]),
  accessory: z.enum(["none", "cat", "glasses", "ribbon", "headphones", "crown"]),
});
export type AvatarConfig = z.infer<typeof avatarSchema>;
export const DEFAULT_AVATAR: AvatarConfig = {
  character: "svg",
  hair: "pink",
  eyes: "sparkle",
  accessory: "cat",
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
