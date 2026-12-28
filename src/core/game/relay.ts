/* A round number determines the question. A reload preserves both the
 * choices and any answer already given, without reissuing the reward. */
import { TICKS_PER_SECOND } from "./config";
import type { GameState } from "./state";

export const RELAY_SECONDS = 30;
export const RELAY_CAP_SECONDS = 120;
export const RELAY_CAP = RELAY_CAP_SECONDS * TICKS_PER_SECOND;
export const RELAY_OPTIONS = 4;

export interface Relay {
  round: number;
  answer: number | null;
  streak: number;
  best: number;
  /** Remaining ticks of double speed. Only active main-line ticks count. */
  charge: number;
}

export function initialRelay(): Relay {
  return { round: 0, answer: null, streak: 0, best: 0, charge: 0 };
}

/** Always specify the recurrence family. A finite list of values alone would
 * admit arbitrarily many continuations. Keep numbers small for mental math. */
export function sequenceQuestion(round: number) {
  let seed = Math.imul(round + 1, 2654435761) >>> 0;
  const pick = (size: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * size);
  };
  const first = 1 + pick(6);
  const a = 2 + pick(7);
  const b = 1 + pick(4);
  const ratio = 2 + pick(2);
  const values = [first];
  function build(family: string, clue: string, step: (last: number, i: number) => number,
    describe: (last: number, prior: number) => string) {
    for (let i = 1; i < 5; i++) values.push(step(values[i - 1]!, i));
    const last = values[4]!;
    const prior = values[3]!;
    const solution = step(last, 5);
    const options = [solution];
    const spread = Math.max(3, Math.floor(Math.abs(solution - last) / 2));
    // Distinct, positive alternatives in a similar range, with no retry loop.
    const candidates = [...new Set([last + last - prior, last + a, last + b,
      solution - 1, solution + 1, solution - spread, solution + spread, solution + 2])]
      .filter(x => x > 0 && x !== solution);
    while (options.length < RELAY_OPTIONS) {
      options.push(candidates.splice(pick(candidates.length), 1)[0]!);
    }
    const slot = pick(RELAY_OPTIONS);
    options[0] = options[slot]!;
    options[slot] = solution;
    return { family, clue, values, options, solution, explanation: describe(last, prior) + " = " + solution };
  }
  switch (round % 6) {
    case 0:
      return build("等差数列", "每次加上同一个数。找出公差。", x => x + a,
        (x, y) => "公差为 " + (x - y) + "，下一项是 " + x + " + " + a);
    case 1:
      return build("等比数列", "每次都乘以同一个数。找出公比。", x => x * ratio,
        x => "公比为 " + ratio + "，下一项是 " + x + " × " + ratio);
    case 2:
      return build("二阶差分", "相邻两项之差组成等差数列。先写出四个差。", (x, i) => x + a + (i - 1) * b,
        (x, y) => "差每次增加 " + b + "，下一项是 " + x + " + (" + (x - y) + " + " + b + ")");
    case 3:
      return build("双项递推", "从第三项起，每一项都是前两项之和。",
        (x, i) => i === 1 ? first + a : x + values[i - 2]!,
        (x, y) => "取最后两项相加，" + y + " + " + x);
    case 4: {
      const other = a + b;
      return build("交替递增", "两种增量交替出现。第 5 步与第 1 步相同。", (x, i) => x + (i % 2 ? a : other),
        x => "轮流加 " + a + " 和 " + other + "，下一项是 " + x + " + " + a);
    }
    default:
      return build("线性递推", "每一步先翻倍，再加同一个整数。", x => 2 * x + b,
        x => "翻倍后再加 " + b + "，下一项是 " + x + " × 2 + " + b);
  }
}

export function answerRelay(s: GameState, index: number): GameState {
  const r = s.relay;
  if (r.answer !== null || !Number.isInteger(index) || index < 0 || index >= RELAY_OPTIONS) return s;
  const q = sequenceQuestion(r.round);
  const correct = q.options[index] === q.solution;
  const streak = correct ? r.streak + 1 : 0;
  const charge = correct ? Math.min(RELAY_CAP, r.charge + RELAY_SECONDS * TICKS_PER_SECOND) : r.charge;
  return { ...s, relay: { ...r, answer: index, streak, best: Math.max(streak, r.best), charge } };
}

export function nextRelay(s: GameState): GameState {
  if (s.relay.answer === null) return s;
  return { ...s, relay: { ...s.relay, round: s.relay.round + 1, answer: null } };
}

/** Spend up to charge ticks at double speed, then finish at ordinary speed. */
export function ticksUntil(baseTicks: number, charge: number): number {
  return Math.max(1, Math.ceil(Math.max(baseTicks / 2, baseTicks - charge) - 1e-9));
}
