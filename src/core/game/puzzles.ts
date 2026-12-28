/* Bounded, reversible maths puzzles. The save holds only button indices.
 * Replaying them is the single source of truth for hints, wins and reloads. */
import {
  add, equal, fromNumber as n, mul, omegaPow, OMEGA as w, ONE, pow,
  termCard, termPsi, termBigomega, termVeblen, type Ord, ZERO,
} from "../ordinal/ordinal";
import { formatOrd } from "../ordinal/format";
import { arrowNotation, CLIMB_RUNGS, veblenFixpoint } from "./ops";

export interface PuzzleView {
  trail: string[];
  solved: boolean;
  available: boolean[];
  /** Extra readings for operations whose notation hides multiple parameters. */
  parameters?: { current: Pair; target: Pair };
}

export interface Puzzle {
  title: string;
  target: string;
  limit: number;
  labels: readonly string[];
  view: (steps: readonly number[]) => PuzzleView | null;
  /** A shortest continuation from the current position, or null for a dead end. */
  solve: (steps: readonly number[]) => number[] | null;
  /** Distinct shortest move sequences, including ties that reach the same intermediate value. */
  solutions: () => number[][];
}

type Move<T> = readonly [string, (x: T) => T | null];

function puzzle<T>(title: string, start: T, target: T, limit: number,
  moves: Move<T>[], show: (x: T) => string, same: (x: T, y: T) => boolean,
  parameters?: (x: T) => Pair): Puzzle {
  const won = (v: T) => same(v, target);
  function replay(steps: readonly number[]) {
    if (steps.length > limit) return null;
    let value = start;
    const trail = [show(value)];
    for (const i of steps) {
      if (won(value) || !Number.isInteger(i)) return null;
      const next = moves[i]?.[1](value);
      if (next == null) return null;
      value = next;
      trail.push(show(next));
    }
    return { value, trail };
  }
  function search(steps: readonly number[], all: boolean): number[][] {
    const pos = replay(steps);
    if (!pos) return [];
    const queue = [{ value: pos.value, path: [] as number[] }];
    const seen = new Map([[show(pos.value), 0]]);
    const paths: number[][] = [];
    for (let i = 0; i < queue.length; i++) {
      const { value, path } = queue[i]!;
      if (paths.length && path.length > paths[0]!.length) break;
      if (won(value)) {
        if (!all) return [path];
        paths.push(path);
        continue;
      }
      if (paths.length || steps.length + path.length >= limit) continue;
      moves.forEach(([, fn], j) => {
        const next = fn(value);
        if (next === null) return;
        const key = show(next);
        const depth = seen.get(key);
        if (depth !== undefined && (!all || depth < path.length + 1)) return;
        seen.set(key, path.length + 1);
        queue.push({ value: next, path: [...path, j] });
      });
    }
    return paths;
  }
  return {
    title, target: show(target), limit, labels: moves.map(([name]) => name),
    view(steps) {
      const pos = replay(steps);
      if (!pos) return null;
      const solved = won(pos.value);
      return {
        trail: pos.trail, solved,
        available: moves.map(([, fn]) => !solved && steps.length < limit && fn(pos.value) !== null),
        parameters: parameters && { current: parameters(pos.value), target: parameters(target) },
      };
    },
    solve: steps => search(steps, false)[0] ?? null,
    solutions: () => search([], true),
  };
}

type Operation = Move<Ord>;
function calc(title: string, start: number | Ord, goal: number | Ord, limit: number, ...ops: Operation[]) {
  return puzzle(title, typeof start === "number" ? n(start) : start,
    typeof goal === "number" ? n(goal) : goal, limit, ops, formatOrd, equal);
}
const plus = (x: number | Ord, name?: string): Operation => {
  const value = typeof x === "number" ? n(x) : x;
  return ["+ " + (name ?? formatOrd(value)), (a) => add(a, value)];
};
const times = (x: number | Ord): Operation => {
  const value = typeof x === "number" ? n(x) : x;
  return ["× " + formatOrd(value), (a) => mul(a, value)];
};
function power(a: Ord, b: Ord): Ord | null {
  const result = pow(a, b);
  return result.ok ? result.value : null;
}
const square: Operation = ["x²", (a) => power(a, n(2))];
const twoPow: Operation = ["2^x", (a) => power(n(2), a)];
const omegaPowX: Operation = ["ω^x", omegaPow];
const prepend: Operation = ["ω + x", (a) => add(w, a)];
const leftMul: Operation = ["ω · x", (a) => mul(w, a)];
const twice: Operation = ["x + x", (a) => add(a, a)];
const nextIndex: Operation = ["φ(x,0)", (a) => [termVeblen(a, ZERO)]];
const one = plus(1);
const omega = plus(w);
const eps = veblenFixpoint(1);
const zeta = veblenFixpoint(2);
const w2 = omegaPow(n(2));
const ww = omegaPow(w);
const psi: Ord = [termPsi([termBigomega([termBigomega(ONE)])])];
const aleph: Ord = [termCard(0, ONE)];
const aleph2: Ord = [termCard(0, n(2))];
const kappa: Ord = [termCard(1, ONE)];
const kappa2: Ord = [termCard(1, n(2))];
const sum = (...xs: Ord[]) => xs.reduce(add, ZERO);

/** For hyperoperations we manipulate the notation's two parameters.
 * Evaluating even one of these numbers as a float would destroy the puzzle. */
type Pair = readonly [number, number];
const raise: Move<Pair> = ["k + 1", ([k, x]) => [k + 1, x]];
const step: Move<Pair> = ["n + 1", ([k, x]) => [k, x + 1]];
const double: Move<Pair> = ["n × 2", ([k, x]) => [k, x * 2]];
const exchange: Move<Pair> = ["k ↔ n", ([k, x]) => [x, k]];
const shift: Move<Pair> = ["k+1, n−1", ([k, x]) => x > 2 ? [k + 1, x - 1] : null];
const stretch: Move<Pair> = ["k × 2", ([k, x]) => [k * 2, x]];
const join: Move<Pair> = ["n + k", ([k, x]) => [k, x + k]];
const pair = (title: string, start: Pair, goal: Pair, limit: number, ...ops: Move<Pair>[]) =>
  puzzle<Pair>(title, start, goal, limit, ops,
    ([k, x]) => arrowNotation("10", k, String(x)), ([a, b], [c, d]) => a === c && b === d,
    value => value);

export interface Chapter {
  name: string;
  tip: string;
  lesson: string;
  puzzles: readonly [Puzzle, Puzzle, Puzzle];
}
function chapter(num: number, tip: string, lesson: string, ...puzzles: [Puzzle, Puzzle, Puzzle]): Chapter {
  const name = CLIMB_RUNGS[num - 1]?.name ?? ["坍缩函数", "阿列夫", "大基数"][num - 14]!;
  return { name, tip, lesson, puzzles };
}

// Index in the flattened book is the stable save id. Append new chapters at the end.
export const CHAPTERS: readonly Chapter[] = [
  chapter(1, "在限定步数内得到目标，同一个运算可以重复使用。",
    "把每步加上的数相加，恰好等于目标减去起点。自然数加法满足交换律，调换这些加数的顺序仍能到达同一个目标。",
    calc("凑成十", 1, 10, 3, one, plus(3), plus(4)),
    calc("补足差值", 3, 20, 3, plus(2), plus(5), plus(7)),
    calc("奇数列", 2, 33, 5, plus(3), plus(7), plus(9))),
  chapter(2, "先乘再加和先加再乘，得到的数会不一样。可以从目标倒推最后一步。",
    "乘法会放大之前的加数。例如先加 3 再翻倍会多出 6，先翻倍再加 3 只会多出 3。",
    calc("翻倍之前", 2, 14, 3, plus(3), times(2), times(3)),
    calc("乘数与余数", 3, 38, 4, plus(2), times(2), times(3)),
    calc("最后一笔", 1, 101, 4, plus(5), times(3), times(4))),
  chapter(3, "x 表示当前读数。平方会放大先前的每次变化，试着拆出一个完全平方数。",
    "从目标倒推，如果上一步是平方，当前值就必须是完全平方数。例如 26 不是完全平方数，减去 1 得到 25，就可以开平方回到 5。",
    calc("平方的邻居", 2, 26, 3, one, plus(3), square),
    calc("成双成对", 3, 98, 4, one, times(2), square),
    calc("连乘四次", 2, 626, 4, one, plus(3), square)),
  chapter(4, "每次使用 2^x，当前读数都会变成新指数。太大而无法精确表示的步骤会变灰。",
    "连续两次使用 2^x 得到 2^(2^x)。例如从 2 开始，两次操作依次得到 4 和 16。括号里的指数先算。",
    calc("搭一座塔", 1, 16, 3, one, plus(2), twoPow),
    calc("塔尖的偏移", 1, 34, 4, one, plus(2), twoPow),
    calc("双重指数", 2, 65539, 4, plus(3), times(2), twoPow)),
  chapter(5, "改写 10↑^k n 的两个参数。k 是箭头个数，n 是右边的数。只需匹配记号。",
    "把读数拆成一对参数 (k, n)。修改 k 会改变运算种类，修改 n 会改变右参数。比较这两个数就能核对整条路线。",
    pair("第三支箭", [2, 2], [3, 6], 3, raise, step, double),
    pair("向上借一", [2, 3], [3, 10], 3, shift, step, double),
    pair("折回", [2, 2], [3, 13], 5, raise, step, double)),
  chapter(6, "k 表示箭头个数，n 表示右参数。交换会把两个参数的位置对调。",
    "交换两次能回到原位。如果在两次交换之间把 n 翻倍，最终翻倍的就是原来的 k。",
    pair("翻转", [2, 4], [4, 6], 3, exchange, step, double),
    pair("阶数为四", [3, 2], [4, 7], 4, exchange, step, double),
    pair("交换次序", [3, 3], [4, 14], 5, exchange, step, double)),
  chapter(7, "k 表示箭头个数。使用 n + k 时，右参数会增加当前的箭头个数。",
    "每次执行 n + k 都会读取当时的 k。从 (4, 2) 出发，在两次 n + k 之间把 k 加 1，右参数就会先加 4 再加 5，正好得到 11。",
    pair("借用阶数", [4, 2], [5, 11], 3, raise, join, double),
    pair("腾挪", [3, 3], [5, 11], 4, shift, join, double),
    pair("平衡两侧", [3, 2], [5, 20], 5, raise, join, double)),
  chapter(8, "箭头超过 8 个时用 ↑^k 简写。升级 k 和更新 n 的先后会改变结果。",
    "把 k 翻倍就把箭头数量翻倍。如果紧接着执行 n + k，右参数增加的是原本箭头数的两倍。",
    pair("简写", [5, 3], [10, 18], 3, stretch, join, step),
    pair("交换增长", [3, 4], [14, 3], 3, stretch, join, exchange),
    pair("层层递增", [3, 2], [13, 18], 5, stretch, raise, join)),
  chapter(9, "顺序很重要。1 + ω = ω，但 ω + 1 比 ω 大一步。试试在不同的一侧加 ω。",
    "右边接上 ω 会吸收左边的有限尾项。要在结果末尾留下有限个点，可以最后添加这些点，或把 ω 放在它们前面。",
    calc("留下尾项", 2, add(w, n(3)), 2, one, omega, prepend),
    calc("吸收", 5, add(w, n(2)), 3, one, omega, prepend),
    calc("并列的极限", 3, add(mul(w, n(3)), ONE), 4, one, omega, prepend)),
  chapter(10, "序数乘法有方向。2 · ω = ω，ω · 2 = ω + ω。右乘有限数只会重复首项的系数。",
    "α·2 表示先后排列两份 α。比如 (ω + 1)·2 = ω + 1 + ω + 1 = ω·2 + 1，第一份里的 1 被第二份的 ω 吸收了。",
    calc("左与右", 3, add(mul(w, n(3)), ONE), 2, one, times(w), leftMul),
    calc("只留一份", w, add(mul(w, n(4)), ONE), 3, one, times(2), times(w)),
    calc("跨过平方", 2, sum(w2, w, w), 4, omega, times(w), leftMul, times(2))),
  chapter(11, "对 ω 的幂右乘 ω，指数就增加 1。低阶项在相加时可能被更大的项吸收。",
    "比较 ω^ω + 1 和 ω^(ω + 1)。前者在幂后追加一个点，后者让指数增加 1，相当于把 ω^ω 右乘 ω。",
    calc("第三次方", w, add(omegaPow(n(3)), ONE), 3, one, times(w), omega),
    calc("极限指数", 1, add(ww, w), 3, omega, omegaPowX, one),
    calc("指数的尾部", 2, add(omegaPow(add(w, ONE)), n(2)), 4, omega, one, omegaPowX, plus(2))),
  chapter(12, "从 1 开始不断取 ω^x，塔高会逐层增加。请注意括号的嵌套位置。",
    "先加 1 再取幂会把这个 1 放进指数，先取幂再加 1 则让它留在塔外。读最外层的括号就能判断最后一步。",
    calc("三层塔", w, add(omegaPow(ww), ONE), 3, one, omega, omegaPowX),
    calc("塔顶加一", w, omegaPow(omegaPow(add(w, ONE))), 3, omega, one, omegaPowX),
    calc("塔底加一", w, omegaPow(add(omegaPow(ww), ONE)), 4, one, omega, omegaPowX)),
  chapter(13, "φ(1,0) = ε₀，φ(2,0) = ζ₀，φ(3,0) = η₀。用较高阶的项清去尾部。",
    "φ(x,0) 用整个当前值作指标。先从 1 加到 2，再取 φ，得到 ζ₀。先取 φ 再加 1 得到的却是 ε₀ + 1。",
    calc("第一个不动点", 1, add(eps, ONE), 2, one, nextIndex, omega),
    calc("越过 ε₀", 1, add(zeta, eps), 3, one, nextIndex, plus(eps)),
    calc("第三层", 1, sum(veblenFixpoint(3), eps, w), 5, one, nextIndex, plus(eps), omega)),
  chapter(14, "把 ψ(Ω^Ω) 看作单独的一项。加上更高阶的项时，原有的小项会被吸收。",
    "若 x = ψ(Ω^Ω) + ε₀，拼接两份 x 时，第二份的首项会吸收第一份的 ε₀。因此 x + x 只保留最后一份尾项。",
    calc("坍缩记号", eps, add(psi, eps), 2, one, plus(psi), plus(eps)),
    calc("双重首项", psi, sum(psi, psi, w, ONE), 3, one, omega, twice),
    calc("重组尾项", w, sum(psi, psi, eps, eps, ONE), 5, plus(psi), plus(eps), twice, one)),
  chapter(15, "把 ℵ 看作初始序数，使用序数加法。这里保留排列顺序，区别于基数加法。",
    "按初始序数相加，ℵ₁ + ℵ₂ = ℵ₂，而 ℵ₂ + ℵ₁ 保留两项。两种排列的集合大小都等于 ℵ₂，顺序类型却不同。",
    calc("不可数之后", w, add(aleph, w), 2, plus(aleph), omega, one),
    calc("保留顺序", aleph, sum(aleph2, aleph, w), 3, plus(aleph), plus(aleph2), omega),
    calc("指标递增", aleph, sum(aleph2, aleph2, aleph, ONE), 4, plus(aleph), plus(aleph2), one, twice)),
  chapter(16, "Inacc₁ 与 Inacc₂ 是游戏中的不可达基数记号。按首项大小，从大到小排列尾项。",
    "先放较大的项，再按降序追加尾项。重复最高项会增加它的系数，较小的项一旦遇到右边更大的项就会被吸收。",
    calc("更高的首项", aleph, add(kappa, aleph), 2, plus(kappa), plus(aleph), omega),
    calc("两种不可达", kappa, sum(kappa2, kappa, w), 3, plus(kappa), plus(kappa2), omega),
    calc("无尽阶梯", kappa, sum(kappa2, kappa2, kappa, aleph, ONE), 5, plus(kappa), plus(kappa2), plus(aleph), one)),
];

export const PUZZLES = CHAPTERS.flatMap((c) => c.puzzles);
export const PUZZLES_PER_CHAPTER = CHAPTERS[0]!.puzzles.length;
