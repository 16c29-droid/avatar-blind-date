import { HAIR_COLORS, type AvatarConfig } from "@/lib/dating";
import { useExpr, type Expr, type ExprStore } from "@/lib/expression";

const INK = "#4a2f45";

type EyeKind = "round" | "sparkle" | "arc" | "sleepy";

function Eye({ kind, cx, blink }: { kind: EyeKind; cx: number; blink: number }) {
  const cy = 112;
  // Squash towards the eye's own centre line as the real eye closes.
  const open = Math.max(0.12, 1 - blink);
  return (
    <g transform={`translate(0 ${cy}) scale(1 ${open}) translate(0 ${-cy})`}>
      <EyeShape kind={kind} cx={cx} cy={cy} />
    </g>
  );
}

function EyeShape({ kind, cx, cy }: { kind: EyeKind; cx: number; cy: number }) {
  if (kind === "round")
    return (
      <g>
        <circle cx={cx} cy={cy} r={7} fill={INK} />
        <circle cx={cx - 2.5} cy={cy - 3} r={2.2} fill="#fff" />
      </g>
    );
  if (kind === "sparkle")
    return (
      <g>
        <ellipse cx={cx} cy={cy} rx={9} ry={10.5} fill={INK} />
        <circle cx={cx - 3} cy={cy - 4} r={3.4} fill="#fff" />
        <circle cx={cx + 3.5} cy={cy + 4} r={1.7} fill="#fff" />
      </g>
    );
  const d =
    kind === "arc"
      ? `M${cx - 9} ${cy + 3} Q${cx} ${cy - 9} ${cx + 9} ${cy + 3}`
      : `M${cx - 9} ${cy - 1} Q${cx} ${cy + 8} ${cx + 9} ${cy - 1}`;
  return <path d={d} stroke={INK} strokeWidth={3.5} strokeLinecap="round" fill="none" />;
}

function Mouth({ expr }: { expr: Expr | null }) {
  const smile = expr?.smile ?? 0.45;
  const open = expr?.mouth ?? 0;
  const half = 8 + smile * 5;
  if (open > 0.08) {
    return (
      <path
        d={`M${100 - half} 134 Q100 ${132 - smile * 2} ${100 + half} 134 Q100 ${138 + open * 20} ${100 - half} 134Z`}
        fill="#8c2f4b"
        stroke={INK}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
    );
  }
  return (
    <path
      d={`M${100 - half} 134 Q100 ${136 + smile * 14} ${100 + half} 134`}
      stroke={INK}
      strokeWidth={3}
      strokeLinecap="round"
      fill="none"
    />
  );
}

/** An avatar that follows a live expression store (see FaceLink). */
export function LiveAvatar({
  store,
  config,
  className,
}: {
  store: ExprStore;
  config: AvatarConfig;
  className?: string;
}) {
  return <Avatar config={config} expr={useExpr(store)} {...(className ? { className } : {})} />;
}

export function Avatar({
  config,
  className,
  expr = null,
}: {
  config: AvatarConfig;
  className?: string;
  expr?: Expr | null;
}) {
  const dx = (expr?.yaw ?? 0) * 11;
  const dy = -(expr?.pitch ?? 0) * 9;
  const head = `translate(${dx * 0.45} ${dy * 0.45}) rotate(${expr?.roll ?? 0} 100 160)`;
  const face = `translate(${dx} ${dy})`;
  const hair = HAIR_COLORS.find((h) => h.id === config.hair)?.hex ?? "#3a2f3a";
  const left = config.eyes === "smile" ? "arc" : config.eyes === "wink" ? "round" : config.eyes;
  const right = config.eyes === "smile" || config.eyes === "wink" ? "arc" : config.eyes;
  const acc = config.accessory;

  return (
    <svg
      viewBox="0 0 200 200"
      className={className}
      role="img"
      aria-label="아바타"
      data-live={expr ? "true" : "false"}
    >
      <path d="M36 200 Q38 162 100 160 Q162 162 164 200Z" fill="#ff7fa8" />
      <rect x={88} y={146} width={24} height={24} rx={9} fill="#ffd6c2" />
      <g transform={head}>
        <path
          d="M30 120 Q26 38 100 36 Q174 38 170 120 Q172 165 150 178 L50 178 Q28 165 30 120Z"
          fill={hair}
        />
        {acc === "cat" && (
          <g>
            <path d="M38 74 L44 18 L88 46Z" fill={hair} />
            <path d="M50 58 L52 34 L72 48Z" fill="#ffb3c7" />
            <path d="M162 74 L156 18 L112 46Z" fill={hair} />
            <path d="M150 58 L148 34 L128 48Z" fill="#ffb3c7" />
          </g>
        )}
        <ellipse cx={100} cy={108} rx={54} ry={52} fill="#ffe6d8" />
        <path
          d="M46 108 Q40 50 100 48 Q160 50 154 108 Q146 82 124 76 Q112 92 88 80 Q62 84 46 108Z"
          fill={hair}
        />
        <path
          d="M70 62 Q88 54 106 58"
          stroke="#fff"
          strokeOpacity={0.4}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
        <g transform={face}>
          <ellipse cx={66} cy={129} rx={9} ry={5} fill="#ff9db5" opacity={0.65} />
          <ellipse cx={134} cy={129} rx={9} ry={5} fill="#ff9db5" opacity={0.65} />
          <Eye kind={left} cx={78} blink={expr?.blinkL ?? 0} />
          <Eye kind={right} cx={122} blink={expr?.blinkR ?? 0} />
          <Mouth expr={expr} />
          {acc === "glasses" && (
            <g stroke="#5b4b8a" strokeWidth={3.5} fill="#fff" fillOpacity={0.18}>
              <circle cx={78} cy={112} r={16} />
              <circle cx={122} cy={112} r={16} />
              <path d="M94 112 L106 112" fill="none" />
            </g>
          )}
        </g>
        {acc === "ribbon" && (
          <g fill="#ff4f86">
            <path d="M144 56 L120 42 L122 72Z" />
            <path d="M144 56 L168 42 L166 72Z" />
            <circle cx={144} cy={57} r={7} fill="#ff86ad" />
          </g>
        )}
        {acc === "headphones" && (
          <g>
            <path
              d="M38 108 Q36 30 100 28 Q164 30 162 108"
              stroke="#7c6cf0"
              strokeWidth={8}
              strokeLinecap="round"
              fill="none"
            />
            <rect x={28} y={94} width={20} height={36} rx={9} fill="#7c6cf0" />
            <rect x={152} y={94} width={20} height={36} rx={9} fill="#7c6cf0" />
          </g>
        )}
        {acc === "crown" && (
          <path
            d="M68 46 L72 16 L88 34 L100 8 L112 34 L128 16 L132 46Z"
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
