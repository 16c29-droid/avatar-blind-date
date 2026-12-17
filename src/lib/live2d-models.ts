import type { Expr } from "./expression";

// Model files live in public/live2d, which is git-ignored: both models' terms forbid
// re-uploading them (the Live2D sample likewise ships only from live2d.com). See public/live2d/README.md.

/** Which part of the model to show, in model-height fractions: centre y and visible height. */
export type Live2DFrame = { centerY: number; height: number };

type SetParam = (id: string, value: number) => void;

export type Live2DModelDef = {
  id: string;
  label: string;
  url: string;
  /** Face close-up framing. */
  face: Live2DFrame;
  /** Head to waist. */
  upper: Live2DFrame;
  /** Writes a tracked face onto the model's own parameters. */
  drive: (set: SetParam, e: Expr) => void;
  /** Parameters held on every frame, tracked or idle (toggles the creators ship as hotkeys). */
  fixed?: Readonly<Record<string, number>>;
  credit: string;
};

export const FRAME_FULL: Live2DFrame = { centerY: 0.5, height: 1 };

/** How much of a Live2D character to show: the face close-up or head to waist. */
export type AvatarView = "face" | "upper";

export function frameFor(def: Live2DModelDef, view: AvatarView): Live2DFrame {
  return view === "upper" ? def.upper : def.face;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export const LIVE2D_MODELS = [
  {
    id: "dafeiyu",
    label: "DeepSeek짱",
    url: "/live2d/dafeiyu/model.model3.json",
    face: { centerY: 0.165, height: 0.19 },
    upper: { centerY: 0.24, height: 0.42 },
    credit: "DeepSeek-chan(大肥鱼) — 원화·분할 神宫凉子, Live2D 모델링 霓虹猫_NeonNeko",
    // Rigged for VTube Studio: head pose goes into the tracking inputs AngleX/Y/Z and
    // PositionX/Y/Z, and the model's physics turns them into head, body and hair
    // movement (ParamAngle* written directly is overwritten by physics).
    drive: (set, e) => {
      const angleX = clamp(e.yaw * 30, -30, 30);
      const angleY = clamp(e.pitch * 30, -30, 30);
      const angleZ = clamp(-e.roll, -30, 30);
      set("AngleX", angleX);
      set("AngleY", angleY);
      set("AngleZ", angleZ);
      set("PositionX", angleX);
      set("PositionY", angleY);
      set("PositionZ", angleZ);
      // Expr is mirrored like a selfie: blinkL is the eye on the viewer's left, which
      // is the model's right eye. 1 is a normal open eye; the model goes to 1.5.
      set("ParamEyeROpen", clamp((1 - e.blinkL) * 1.1, 0, 1.5));
      set("ParamEyeLOpen", clamp((1 - e.blinkR) * 1.1, 0, 1.5));
      set("JawOpen", e.mouth);
      set("ParamMouthOpenY", e.mouth);
      set("MouthSmile_L", e.smile);
      set("MouthSmile_R", e.smile);
      set("ParamMouthForm", clamp(e.smile * 1.5 - 0.5, -1, 1));
      set("EyeSmile", clamp((e.smile - 0.3) / 0.6));
    },
  },
  {
    id: "miku",
    label: "미쿠",
    url: "/live2d/miku/model.model3.json",
    face: { centerY: 0.11, height: 0.16 },
    upper: { centerY: 0.19, height: 0.34 },
    // The creators' own "Watermark" hotkey (S+Y in their guide) turns the banner off.
    fixed: { Watermark: 1 },
    credit: "RetrynowMiku(いますぐ輪廻 팬 모델) — 그림 Ruby_鸣哔うび, Live2D 리깅 慈善小霓",
    // Standard Cubism head parameters; its physics moves the body from them.
    drive: (set, e) => {
      set("ParamAngleX", clamp(e.yaw * 30, -30, 30));
      set("ParamAngleY", clamp(e.pitch * 30, -30, 30));
      set("ParamAngleZ", clamp(-e.roll * 1.2, -30, 30));
      set("ParamEyeROpen", clamp((1 - e.blinkL) * 1.1, 0, 1.3));
      set("ParamEyeLOpen", clamp((1 - e.blinkR) * 1.1, 0, 1.3));
      set("JawOpen", e.mouth);
      set("ParamMouthOpenY", e.mouth);
      set("ParamMouthForm", clamp(e.smile * 1.5 - 0.5, -1, 1));
    },
  },
  {
    id: "mikupro",
    label: "하츠네 미쿠",
    url: "/live2d/mikupro/model.model3.json",
    face: { centerY: 0.14, height: 0.24 },
    upper: { centerY: 0.22, height: 0.42 },
    credit: "하츠네 미쿠 샘플 모델 — 일러스트 Crypton Future Media, 모델링 Live2D",
    // Live2D's standard parameter set; the body follows the head a little.
    drive: (set, e) => {
      const angleX = clamp(e.yaw * 30, -30, 30);
      const angleY = clamp(e.pitch * 30, -30, 30);
      const angleZ = clamp(-e.roll * 1.2, -30, 30);
      set("ParamAngleX", angleX);
      set("ParamAngleY", angleY);
      set("ParamAngleZ", angleZ);
      set("ParamBodyAngleX", angleX / 3);
      set("ParamBodyAngleZ", angleZ / 3);
      set("ParamEyeROpen", clamp((1 - e.blinkL) * 1.1, 0, 1));
      set("ParamEyeLOpen", clamp((1 - e.blinkR) * 1.1, 0, 1));
      set("ParamEyeLSmile", clamp((e.smile - 0.3) / 0.6));
      set("ParamEyeRSmile", clamp((e.smile - 0.3) / 0.6));
      set("ParamMouthOpenY", e.mouth);
      set("ParamMouthForm", clamp(e.smile * 2 - 1, -1, 1));
    },
  },
] as const satisfies readonly Live2DModelDef[];

export type Live2DModelId = (typeof LIVE2D_MODELS)[number]["id"];

export function live2dModel(id: string): Live2DModelDef | null {
  return LIVE2D_MODELS.find((m) => m.id === id) ?? null;
}
