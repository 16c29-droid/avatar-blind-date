import { useId, type CSSProperties, type ReactNode } from "react";

import { HAIR_COLORS, SKIN_TONES, type AvatarConfig } from "@/lib/dating";
import type { Expr } from "@/lib/expression";

const INK = "#3b2a2a";
const IRIS = "#6b4636";
const LIP = "#c8566c";
const EYE_Y = 96;
const MOUTH_Y = 127;

function shade(hex: string, factor: number) {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number) => Math.round(((n >> shift) & 255) * factor);
  return `rgb(${part(16)} ${part(8)} ${part(0)})`;
}

function Eye({
  id,
  cx,
  blink,
  smile,
  lookX,
  lookY,
}: {
  id: string;
  cx: number;
  blink: number;
  smile: number;
  lookX: number;
  lookY: number;
}) {
  // A real smile narrows the eyes a little.
  const open = Math.max(0, 1 - blink) * (1 - smile * 0.22);
  const lid = `M${cx - 11} ${EYE_Y + 1} Q${cx} ${EYE_Y - 14.5 * open + (1 - open) * 5} ${cx + 11} ${EYE_Y + 1}`;
  const px = cx + lookX * 4;
  const py = EYE_Y - lookY * 2.5;
  return (
    <g>
      {open > 0.14 && (
        <>
          <clipPath id={id}>
            <ellipse cx={cx} cy={EYE_Y} rx={10.5} ry={7 * open} />
          </clipPath>
          <ellipse cx={cx} cy={EYE_Y} rx={10.5} ry={7 * open} fill="#fff" />
          <g clipPath={`url(#${id})`}>
            <circle cx={px} cy={py} r={6.2} fill={IRIS} />
            <circle cx={px} cy={py} r={2.9} fill={INK} />
            <circle cx={px - 2} cy={py - 2.4} r={1.7} fill="#fff" />
          </g>
        </>
      )}
      <path d={lid} stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none" />
    </g>
  );
}

function Brow({ cx, brow, inner, color }: { cx: number; brow: number; inner: 1 | -1; color: string }) {
  const frown = Math.max(-brow, 0);
  const y = 81 - Math.max(brow, 0) * 6.5 + frown * 2.5;
  return (
    <path
      d={`M${cx - 11} ${y + 1.5} Q${cx} ${y - 4} ${cx + 11} ${y + 1}`}
      transform={`rotate(${inner * frown * 16} ${cx} ${y})`}
      stroke={color}
      strokeWidth={3.4}
      strokeLinecap="round"
      fill="none"
    />
  );
}

function Mouth({ id, smile, open }: { id: string; smile: number; open: number }) {
  const half = 10 + smile * 7 - open * 1.5;
  const corner = MOUTH_Y - smile * 4.5;
  const top = MOUTH_Y + smile * 1.5;
  const bottom = MOUTH_Y + smile * 9 + open * 27;
  const d = `M${100 - half} ${corner} Q100 ${top} ${100 + half} ${corner} Q100 ${bottom} ${100 - half} ${corner}Z`;
  const gap = (bottom - top) / 2;
  return (
    <g>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <path d={d} fill="#7a2338" />
      {gap > 2.5 && (
        <g clipPath={`url(#${id})`}>
          <rect x={100 - half} y={corner - 3} width={half * 2} height={(top - corner) / 2 + 6.5} fill="#fff" />
          {open > 0.35 && <ellipse cx={100} cy={(corner + bottom) / 2 + 3} rx={7} ry={5} fill="#e0707f" />}
        </g>
      )}
      <path d={d} fill="none" stroke={LIP} strokeWidth={2.6} strokeLinejoin="round" />
    </g>
  );
}

const FRINGE =
  "M60 96 C54 52 76 36 100 36 C124 36 146 52 140 96 C137 80 130 68 118 62 C104 72 84 72 70 66 C64 76 61 86 60 96Z";
const CAP =
  "M58 100 C50 44 76 34 100 34 C124 34 150 44 142 100 C142 108 138 112 136 112 L64 112 C62 112 58 108 58 100Z";

function hairParts(style: AvatarConfig["style"]): { back: ReactNode; front: ReactNode } {
  const fringe = <path d={FRINGE} />;
  switch (style) {
    case "short":
      return { back: <path d={CAP} />, front: fringe };
    case "bob":
      return {
        back: (
          <path d="M52 92 C46 40 74 30 100 30 C126 30 154 40 148 92 L150 138 Q150 150 138 148 L62 148 Q50 150 50 138Z" />
        ),
        front: fringe,
      };
    case "long":
      return {
        back: (
          <path d="M52 92 C46 40 74 30 100 30 C126 30 154 40 148 92 L158 186 Q158 198 146 198 L54 198 Q42 198 42 186Z" />
        ),
        front: fringe,
      };
    case "ponytail":
      return {
        back: (
          <>
            <path d={CAP} />
            <path d="M132 44 C166 40 180 78 170 124 C166 142 152 146 152 132 C156 104 150 84 134 74Z" />
          </>
        ),
        front: fringe,
      };
    case "bun":
      return {
        back: (
          <>
            <path d={CAP} />
            <circle cx={100} cy={27} r={17} />
          </>
        ),
        front: fringe,
      };
    case "curly":
      return {
        back: (
          <>
            {[
              [58, 70, 16],
              [52, 96, 15],
              [58, 122, 14],
              [142, 70, 16],
              [148, 96, 15],
              [142, 122, 14],
              [76, 46, 17],
              [100, 38, 18],
              [124, 46, 17],
            ].map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
            ))}
          </>
        ),
        front: (
          <>
            {[
              [68, 64],
              [84, 55],
              [100, 52],
              [116, 55],
              [132, 64],
            ].map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r={12.5} />
            ))}
          </>
        ),
      };
  }
}

/**
 * A human-style avatar. Eyes, brows and mouth are never configured: they follow `expr`.
 * `mask` draws only the head, for laying over a real face in the camera picture.
 */
export function Avatar({
  config,
  className,
  style,
  expr = null,
  mask = false,
}: {
  config: AvatarConfig;
  className?: string;
  style?: CSSProperties;
  expr?: Expr | null;
  mask?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const dx = (expr?.yaw ?? 0) * 10;
  const dy = -(expr?.pitch ?? 0) * 8;
  const roll = expr?.roll ?? 0;
  // Over a real face the head position comes from the camera, so only tilt it.
  const head = mask
    ? `rotate(${roll} 100 95)`
    : `translate(${dx * 0.5} ${dy * 0.5}) rotate(${roll} 100 150)`;
  const smile = expr?.smile ?? 0.35;
  const hair = HAIR_COLORS.find((h) => h.id === config.hair)?.hex ?? "#3a2f3a";
  const skin = SKIN_TONES.find((s) => s.id === config.skin)?.hex ?? "#ffe3d3";
  const skinShade = shade(skin, 0.86);
  const parts = hairParts(config.style);
  const acc = config.accessory;

  return (
    <svg
      viewBox="0 0 200 200"
      className={className}
      {...(style ? { style } : {})}
      role="img"
      aria-label="아바타"
      data-live={expr ? "true" : "false"}
      data-smile={smile.toFixed(2)}
    >
      <g transform={head} fill={hair}>
        {parts.back}
      </g>
      {!mask && (
        <g>
          <path d="M26 200 Q28 174 72 166 L128 166 Q172 174 174 200Z" fill="#ff7fa8" />
          <path d="M84 166 Q100 186 116 166Z" fill={skin} />
          <rect x={88} y={130} width={24} height={42} rx={10} fill={skinShade} />
        </g>
      )}
      <g transform={head}>
        {acc === "cat" && (
          <g>
            <path d="M62 62 L62 18 L94 40Z" fill={hair} />
            <path d="M68 50 L67 29 L83 41Z" fill="#ffb3c7" />
            <path d="M138 62 L138 18 L106 40Z" fill={hair} />
            <path d="M132 50 L133 29 L117 41Z" fill="#ffb3c7" />
          </g>
        )}
        <ellipse cx={61} cy={98} rx={6.5} ry={10} fill={skinShade} />
        <ellipse cx={139} cy={98} rx={6.5} ry={10} fill={skinShade} />
        <path
          d="M62 90 C62 58 78 46 100 46 C122 46 138 58 138 90 C138 118 120 142 100 142 C80 142 62 118 62 90Z"
          fill={skin}
        />
        <g fill={hair}>{parts.front}</g>
        <path
          d="M74 56 Q90 46 108 50"
          stroke="#fff"
          strokeOpacity={0.3}
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
        <g transform={`translate(${dx} ${dy})`}>
          <ellipse cx={72} cy={113} rx={8.5} ry={4.5} fill="#ff8fa3" opacity={0.2 + smile * 0.45} />
          <ellipse cx={128} cy={113} rx={8.5} ry={4.5} fill="#ff8fa3" opacity={0.2 + smile * 0.45} />
          <Brow cx={82} brow={expr?.brow ?? 0} inner={1} color={shade(hair, 0.55)} />
          <Brow cx={118} brow={expr?.brow ?? 0} inner={-1} color={shade(hair, 0.55)} />
          <Eye
            id={`${uid}l`}
            cx={82}
            blink={expr?.blinkL ?? 0}
            smile={smile}
            lookX={expr?.lookX ?? 0}
            lookY={expr?.lookY ?? 0}
          />
          <Eye
            id={`${uid}r`}
            cx={118}
            blink={expr?.blinkR ?? 0}
            smile={smile}
            lookX={expr?.lookX ?? 0}
            lookY={expr?.lookY ?? 0}
          />
          <path
            d="M100 102 Q95 113 98 116 Q101 118 104 116"
            stroke={shade(skin, 0.7)}
            strokeWidth={2.2}
            strokeLinecap="round"
            fill="none"
          />
          <Mouth id={`${uid}m`} smile={smile} open={expr?.mouth ?? 0} />
          {acc === "glasses" && (
            <g stroke="#3f3a52" strokeWidth={3} fill="#fff" fillOpacity={0.15}>
              <circle cx={82} cy={EYE_Y} r={14.5} />
              <circle cx={118} cy={EYE_Y} r={14.5} />
              <path d="M96.5 96 L103.5 96" fill="none" />
            </g>
          )}
        </g>
        {acc === "earrings" && (
          <g fill="#ffd23f" stroke="#e3a600" strokeWidth={1.5}>
            <circle cx={60} cy={113} r={4.5} />
            <circle cx={140} cy={113} r={4.5} />
          </g>
        )}
        {acc === "ribbon" && (
          <g fill="#ff4f86">
            <path d="M134 50 L113 37 L115 65Z" />
            <path d="M134 50 L155 37 L153 65Z" />
            <circle cx={134} cy={51} r={6.5} fill="#ff86ad" />
          </g>
        )}
        {acc === "headphones" && (
          <g>
            <path
              d="M55 94 Q51 28 100 26 Q149 28 145 94"
              stroke="#7c6cf0"
              strokeWidth={7}
              strokeLinecap="round"
              fill="none"
            />
            <rect x={45} y={82} width={17} height={32} rx={8} fill="#7c6cf0" />
            <rect x={138} y={82} width={17} height={32} rx={8} fill="#7c6cf0" />
          </g>
        )}
        {acc === "crown" && (
          <path
            d="M76 42 L78 15 L91 31 L100 9 L109 31 L122 15 L124 42Z"
            fill="#ffd23f"
            stroke="#e3a600"
            strokeWidth={3}
            strokeLinejoin="round"
          />
        )}
      </g>
    </svg>
  );
}
