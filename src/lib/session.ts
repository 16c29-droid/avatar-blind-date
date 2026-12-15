import { useEffect, useState } from "react";
import { avatarSchema, DEFAULT_AVATAR, type AvatarConfig } from "./dating";

const TOKEN_KEY = "dugeun.token";
const PROFILE_KEY = "dugeun.profile";

export type LocalProfile = { nickname: string; mbti: string; avatar: AvatarConfig };

/** Browser only: call from effects and event handlers. */
export function getToken(): string {
  let token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

export function useToken(): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(getToken()), []);
  return token;
}

export function readProfile(): LocalProfile | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    return {
      nickname: typeof r["nickname"] === "string" ? r["nickname"] : "",
      mbti: typeof r["mbti"] === "string" ? r["mbti"] : "ENFP",
      avatar: avatarSchema.safeParse(r["avatar"]).data ?? DEFAULT_AVATAR,
    };
  } catch {
    return null;
  }
}

export function writeProfile(profile: LocalProfile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}
