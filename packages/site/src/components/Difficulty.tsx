import type { Difficulty as Level } from "../data/model";

const LEVELS: Level[] = ["easy", "medium", "hard", "insane"];

// A four-pip gauge: the filled pips carry the rating, the word confirms it.
export function Difficulty({ level }: { level: Level }) {
  const filled = LEVELS.indexOf(level) + 1;
  return (
    <span className={`gauge gauge-${level}`}>
      <span className="gauge-pips" aria-hidden="true">
        {LEVELS.map((l, i) => (
          <i key={l} className={i < filled ? "on" : undefined} />
        ))}
      </span>
      {level}
    </span>
  );
}
