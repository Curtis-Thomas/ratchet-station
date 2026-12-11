import { HARDENED_DAYS } from "../data/model";

interface Props {
  days: number;
  label: string;
  caption: string;
}

const SIZE = 260;
const C = SIZE / 2;
const OUTER = 118;
const INNER = 100;
const STEP = 360 / HARDENED_DAYS;

// One sawtooth per day: a vertical face and a sloped back, like a real ratchet.
function toothPoints(): string {
  const half = (STEP * Math.PI) / 360;
  const x = (r: number, a: number) => (C + r * Math.sin(a)).toFixed(2);
  const y = (r: number, a: number) => (C - r * Math.cos(a)).toFixed(2);
  return [
    `${x(INNER, -half)},${y(INNER, -half)}`,
    `${x(OUTER, half * 0.55)},${y(OUTER, half * 0.55)}`,
    `${x(INNER + 2, half)},${y(INNER + 2, half)}`,
  ].join(" ");
}

export function RatchetWheel({ days, label, caption }: Props) {
  const filled = Math.min(days, HARDENED_DAYS);
  const points = toothPoints();
  return (
    <figure className="wheel">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`${label}: ${filled} of ${HARDENED_DAYS} days unbroken`}
      >
        <circle cx={C} cy={C} r={INNER - 1} className="wheel-hub" />
        {Array.from({ length: HARDENED_DAYS }, (_, i) => (
          <polygon
            // biome-ignore lint/suspicious/noArrayIndexKey: teeth are positional and never reorder
            key={i}
            points={points}
            transform={`rotate(${i * STEP} ${C} ${C})`}
            className={i < filled ? "tooth tooth-on" : "tooth"}
          />
        ))}
        <g className="wheel-pawl">
          <polygon
            points={`${C + 46},${C - OUTER - 20} ${C + 2},${C - OUTER + 6} ${C + 50},${C - OUTER - 9}`}
          />
          <circle cx={C + 48} cy={C - OUTER - 14} r={7} />
        </g>
        <text x={C} y={C - 8} className="wheel-days" textAnchor="middle">
          {filled}
        </text>
        <text x={C} y={C + 18} className="wheel-sub" textAnchor="middle">
          {`of ${HARDENED_DAYS} days`}
        </text>
        <text x={C} y={C + 42} className="wheel-label" textAnchor="middle">
          {label}
        </text>
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
