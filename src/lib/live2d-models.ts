import type { Expr } from "./expression";
import type { Live2DAction } from "./live2d-actions";

// Model files live in public/live2d, which is git-ignored: both models' terms forbid
// re-uploading them. See public/live2d/README.md.

/** Which part of the model to show, in model-height fractions: centre y and visible height. */
export type Live2DFrame = { centerY: number; height: number };

type SetParam = (id: string, value: number) => void;

export type Live2DModelDef = {
  id: string;
  label: string;
  url: string;
  /** Folder holding the model's exp/ and motion/ files. */
  dir: string;
  /** Expressions and poses the player can switch on (see live2d-actions). */
  actions: readonly Live2DAction[];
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
    dir: "/live2d/dafeiyu",
    actions: [
      { id: "blush", label: "볼 빨개짐", kind: "exp", category: "face" },
      { id: "heart_eyes", label: "하트 눈", kind: "exp", group: "eyes", category: "face" },
      { id: "swirl_eyes", label: "빙글빙글 눈", kind: "exp", group: "eyes", category: "face" },
      { id: "xx_eyes", label: "＞＜", kind: "exp", group: "eyes", category: "face" },
      { id: "smug_eyes", label: "능글 눈", kind: "exp", group: "eyes", category: "face" },
      { id: "tears", label: "눈물", kind: "exp", category: "face" },
      { id: "sweat", label: "식은땀", kind: "exp", category: "face" },
      { id: "gloom", label: "그늘진 얼굴", kind: "exp", category: "face" },
      { id: "fang", label: "토끼 이빨", kind: "exp", category: "face" },
      { id: "chest", label: "가슴에 손", kind: "pose", group: "hand", category: "body" },
      { id: "finger", label: "검지 척", kind: "pose", group: "hand", category: "body" },
      { id: "grass", label: "강아지풀", kind: "pose", group: "hand", category: "body" },
      { id: "lean", label: "앞으로 숙이기", kind: "exp", category: "body" },
      { id: "glasses", label: "뿔테 안경", kind: "exp", group: "glasses", category: "deco" },
      { id: "monocle", label: "외알 안경", kind: "exp", group: "glasses", category: "deco" },
      { id: "basin", label: "양푼 모자", kind: "exp", category: "deco" },
      { id: "loading", label: "로딩 중", kind: "exp", category: "deco" },
    ],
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
    dir: "/live2d/miku",
    // The creators' other arm poses leave a see-through arm in this renderer; left out.
    actions: [
      { id: "blush", label: "볼 빨개짐", kind: "exp", category: "face" },
      { id: "side_blush", label: "수줍음", kind: "exp", category: "face" },
      { id: "star", label: "반짝 별", kind: "exp", category: "face" },
      { id: "fang", label: "송곳니 미소", kind: "exp", category: "face" },
      { id: "wide_mouth", label: "입 크게", kind: "exp", category: "face" },
      { id: "squint_eyes", label: "실눈", kind: "exp", group: "eyes", category: "face" },
      { id: "dead_eyes", label: "멍한 눈", kind: "exp", group: "eyes", category: "face" },
      { id: "tears", label: "눈물", kind: "exp", category: "face" },
      { id: "crying", label: "엉엉", kind: "exp", category: "face" },
      { id: "gloom", label: "시무룩", kind: "exp", category: "face" },
      { id: "sweat", label: "땀방울", kind: "exp", category: "face" },
      { id: "hand_chest", label: "가슴에 손", kind: "exp", group: "pose", category: "body" },
      { id: "open_arms", label: "팔 벌리기(교복)", kind: "exp", group: "pose", category: "body" },
      { id: "behind_back", label: "뒷짐", kind: "exp", group: "pose", category: "body" },
      { id: "staff2", label: "지팡이 들기", kind: "exp", group: "pose", category: "body" },
      { id: "uniform", label: "교복", kind: "exp", group: "outfit", category: "deco" },
      { id: "magic_eyes", label: "교복 + 마법 눈", kind: "exp", group: "outfit", category: "deco" },
      { id: "pink_paint", label: "핑크 물감", kind: "exp", category: "deco" },
    ],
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
] as const satisfies readonly Live2DModelDef[];

export type Live2DModelId = (typeof LIVE2D_MODELS)[number]["id"];

export function live2dModel(id: string): Live2DModelDef | null {
  return LIVE2D_MODELS.find((m) => m.id === id) ?? null;
}
