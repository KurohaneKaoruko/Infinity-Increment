/* 运算 / 记号路线 — a game itinerary through exact notation examples.
 *
 * Each displayed finite expression is exact, and each ordinal checkpoint is
 * represented as an ordinal. The finite gates are pacing abstractions: the
 * game does not claim a finite threshold proves a mathematical limit.
 *
 *   有限记号示例(base 10)   8 级
 *     加法 → 乘法 → 乘方 → 迭代幂次(↑↑) → 五级(↑↑↑) → 六级(↑↑↑↑)
 *       → 七级(↑↑↑↑↑) → **箭头层数**
 *   ── 游戏检查点 ── 对自然数取上确界 sup(n<ω)=ω
 *
 *   序数记号路线(base ω)      5 级
 *     后继(ω+n) → 乘法(ω·n) → 乘方(ω^n) → 迭代幂次(ω↑↑n)
 *       → **Γ₀ 的基本序列**
 *   ── 游戏检查点 ── 迭代 F(α)=φ_α(0) 的上确界是 Γ₀
 *
 * 有限 Knuth 记号与序数 Veblen 记号不是同一条数学运算链，因此这里不把
 * “箭头数 k”与“Veblen 指标 k”宣称为同一个对象。二者只是连续的教学路线；
 * 真正使用的数学关系是 sup(n<ω)=ω 与 sup(Fⁿ(ε₀))=Γ₀。
 *
 * Breaking a rung changes the notation by design; deployed operators retune
 * to the next rung instead of forcing a repetitive rebuild. It is not a claim
 * that the previous notation is mathematically incapable of expressing the
 * next value.
 *
 * The *count* is continuous across a mutation: breaking 加法 hands the count
 * over to 乘法, so the reading folds (1,800 → 10·1,800) instead of restarting
 * at 10·0 = 0. Only the operation changes, never the count.
 *
 * Pure core: no I/O, no DOM. Progress is a plain count (it never leaves the
 * rung's threshold), so no BigNum is needed on the hot path. */
import {
  ONE,
  OMEGA,
  ZERO,
  add,
  fromNumber,
  termOmega,
  termVeblen,
  type Ord,
} from "../ordinal/ordinal";
import { formatOrd } from "../ordinal/format";

export type ClimbPhase = "finite" | "ordinal";

export interface Rung {
  /** 1-based rung number across the whole climb */
  n: number;
  id: string;
  name: string;
  /** one-glyph summary for the ladder strip */
  glyph: string;
  phase: ClimbPhase;
  /** the progress unit ("计数" / "塔高" / "箭头数" …) */
  unit: string;
  /** 这一级的机器到底在算什么 */
  what: string;
  /** 破级瞬间发生了什么突变 */
  mutation: string;
  /** 破级之后数值改用什么记号书写 */
  nextNotation: string;
  /** 破级所需的进度(未填时按 CLIMB_THRESHOLD_GROWTH 推导) */
  threshold: number;
  /** 该级固定门槛:序数塔的塔高受引擎嵌套预算限制,不能无限增长 */
  fixedThreshold?: number;
  /** 每台机器每秒推进的进度 */
  rate: number;
  /** 第 1 台机器的价格(货币) */
  baseCost: number;
  /** 每多一台机器的价格倍率 */
  costMult: number;
  /** 这一级最多能部署多少台机器(超出的算力是浪费) */
  maxDrivers: number;
  /** 该进度对应的数值写法 */
  render: (progress: number) => string;
  /** 序数阶段:该进度对应的真实序数值 */
  ordinal?: (progress: number) => Ord;
  /** 进度 → 仪表上显示的自变量(计数跨级连续时就是 base + progress) */
  argOf?: (progress: number) => number;
  /** 进度满格时的自变量(进度条右端) */
  argMax?: number;
}

/* ------------------------------------------------------------------ */
/* Balance constants (all pacing lives here)                           */
/* ------------------------------------------------------------------ */

/** 每破一级,算力 ×2^4 = 16 —— 破级本身就是产出突变 */
export const CLIMB_BRIDGE = 4;
/** 第一级的进度门槛 */
export const CLIMB_BASE_THRESHOLD = 1800;
/** 每级门槛 ×1.15 —— 越往上,同一级的台阶越高 */
export const CLIMB_THRESHOLD_GROWTH = 1.15;
/** 第一级第一台机器的价格(货币) */
export const CLIMB_BASE_COST = 6;
/** 机器价格倍率(每多一台) */
export const DRIVER_COST_MULT = 1.22;
/** 每台机器每秒推进的进度 */
export const DRIVER_RATE = 1;
/** 第 n 级的机器上限 */
export const DRIVER_BASE_LIMIT = 8;
export const DRIVER_LIMIT_STEP = 1;

/** 未固定门槛的级按这个公式推导 */
function growthThreshold(i: number): number {
  return Math.round(CLIMB_BASE_THRESHOLD * CLIMB_THRESHOLD_GROWTH ** i);
}

/** 第 n 级第 1 台机器的价格 */
export function driverBaseCost(n: number): number {
  return CLIMB_BASE_COST * (CLIMB_THRESHOLD_GROWTH * 2 ** CLIMB_BRIDGE) ** (n - 1);
}

/** 第 n 级第 owned+1 台机器的价格 */
export function driverCost(n: number, owned: number): number {
  return Math.ceil(driverBaseCost(n) * DRIVER_COST_MULT ** owned);
}

/** 第 n 级能部署的机器上限 */
export function driverLimit(n: number): number {
  return DRIVER_BASE_LIMIT + DRIVER_LIMIT_STEP * (n - 1);
}

/** 这一级破级瞬间的算力桥:2^(4·(n-1)) */
export function rungIncomeMult(n: number): number {
  return 2 ** (CLIMB_BRIDGE * (n - 1));
}

/* ------------------------------------------------------------------ */
/* Notation                                                            */
/* ------------------------------------------------------------------ */

/** Thousands-separated integer. */
function count(p: number): string {
  return Math.floor(p).toLocaleString("en-US");
}

/** k 个 Knuth 上箭头,写成 a↑↑…↑b;k 大了就退回计数写法(这本身就是「写不下」的信号)。 */
export function arrowNotation(base: string, k: number, arg: string): string {
  const n = Math.max(2, Math.floor(k));
  if (n <= 8) return `${base}${"↑".repeat(n)}${arg}`;
  return `${base}↑^${count(n)} ${arg}`;
}

/** ω↑↑h — a tower of h ω's. h = 0 → 1, h = 1 → ω. */
export function omegaTower(h: number): Ord {
  let x: Ord = ONE;
  for (let i = 0; i < h; i++) x = [termOmega(x)];
  return x;
}

/** 第 12 级(ω↑↑n)的进度 → 塔高。进度就是塔高本身,所以界面上的
 *  「+X 塔高/s」与真实增长 1:1。塔高受引擎 DEPTH_LIMIT = 48 约束,封顶 42。 */
function omegaTowerHeight(progress: number): number {
  return Math.max(2, Math.min(42, 2 + Math.floor(progress)));
}

/** ω·n as a value (ω^1 · n). */
function omegaTimes(n: number): Ord {
  return [{ head: { kind: "omega", exp: ONE }, coef: Math.max(1, Math.floor(n)) }];
}

/** ω^p as a value. */
function omegaPow(p: number): Ord {
  return [termOmega(fromNumber(Math.max(1, Math.floor(p))))];
}

/** ω + p as a value. */
function omegaPlus(p: number): Ord {
  return add(OMEGA, fromNumber(Math.floor(p)));
}

/** Binary Veblen sequence φ(k, 0): ε₀, ζ₀, η₀, … (not cofinal in Γ₀). */
export function veblenFixpoint(k: number): Ord {
  return [termVeblen(fromNumber(Math.max(1, Math.floor(k))), ZERO)];
}

/**
 * A genuine finite fundamental sequence for Γ₀ under the convention
 * F(α)=φ_α(0): start at ε₀ and iterate F. Its supremum is Γ₀. The game
 * samples this sequence at a bounded number of steps; the bound is a UI/game
 * constraint, not a claim that Γ₀ is reached at a finite index.
 */
export function gammaFundamental(index: number): Ord {
  const steps = Math.max(0, Math.min(40, Math.floor(index)));
  let value: Ord = [termVeblen(ONE, ZERO)];
  for (let i = 0; i < steps; i++) value = [termVeblen(value, ZERO)];
  return value;
}

/* ------------------------------------------------------------------ */
/* The ladder                                                          */
/* ------------------------------------------------------------------ */

/** Argument offset per rung — filled in below from the balance constants.
 *  Rungs that keep counting (see CARRY) read `op(base + progress)` instead of
 *  `op(progress)`, so the reading never drops when the notation mutates. */
const BASE: number[] = [];

const RUNGS: Rung[] = [
  {
    n: 1,
    id: "add",
    name: "加法",
    glyph: "+",
    phase: "finite",
    unit: "计数",
    what: "每一步加 1。机器越多，每秒前进的步数也越多。",
    mutation: "把 10 重复相加 n 次，就能用乘法写成 10·n。",
    nextNotation: "10·n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => count(p),
  },
  {
    n: 2,
    id: "mul",
    name: "乘法",
    glyph: "×",
    phase: "finite",
    unit: "倍数",
    what: "每一步加 10。n 从上一关的计数继续增长，读数为 10·n。",
    mutation: "把 10 连乘 n 次，读数改写成 10^n。",
    nextNotation: "10^n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `10·${count(p)}`,
  },
  {
    n: 3,
    id: "pow",
    name: "乘方",
    glyph: "^",
    phase: "finite",
    unit: "指数",
    what: "10^n 是 1 后面接 n 个零。每推进一步，指数增加 1。",
    mutation: "让指数也变成幂，逐层搭起 10 的指数塔。",
    nextNotation: "10↑↑n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `10^${count(p)}`,
  },
  {
    n: 4,
    id: "tetration",
    name: "迭代幂次",
    glyph: "↑↑",
    phase: "finite",
    unit: "塔高",
    what: "10↑↑3 = 10^(10^10)。从塔顶向下计算，n 表示塔高。",
    mutation: "反复执行双箭头运算，得到三个箭头的五级超运算。",
    nextNotation: "10↑↑↑n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `10↑↑${count(p)}`,
  },
  {
    n: 5,
    id: "pentation",
    name: "五级超运算",
    glyph: "↑↑↑",
    phase: "finite",
    unit: "高度",
    what: "10↑↑↑2 = 10↑↑10。右参数每增加 1，就用上一个结果作为下一座塔的高度。",
    mutation: "再迭代一次，箭头从三个增加到四个。",
    nextNotation: "10↑↑↑↑n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `10↑↑↑${count(p)}`,
  },
  {
    n: 6,
    id: "hexation",
    name: "六级超运算",
    glyph: "↑↑↑↑",
    phase: "finite",
    unit: "高度",
    what: "10↑↑↑↑2 = 10↑↑↑10。游戏只追踪记号和参数，无需写出完整数值。",
    mutation: "重复四箭头运算，用五个箭头记录结果。",
    nextNotation: "10↑↑↑↑↑n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `10↑↑↑↑${count(p)}`,
  },
  {
    n: 7,
    id: "heptation",
    name: "七级超运算",
    glyph: "↑⁵",
    phase: "finite",
    unit: "高度",
    what: "读数中的五个箭头固定，机器推动右边的参数 n 增长。",
    mutation: "接下来固定右参数为 3，让机器增加箭头个数 k。",
    nextNotation: "10↑^k 3",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `10↑↑↑↑↑${count(p)}`,
  },
  {
    n: 8,
    id: "arrows",
    name: "箭头层数",
    glyph: "↑^k",
    phase: "finite",
    unit: "箭头数",
    what: "10↑^k 3 表示 10 和 3 之间有 k 个上箭头。每个有限的 k 都给出一个有限数。",
    mutation: "完成后跳到 ω。它大于每一个自然数，代表整个自然数列的顺序。",
    nextNotation: "ω",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => arrowNotation("10", Math.max(6, p), "3"),
  },
  {
    n: 9,
    id: "omega-succ",
    name: "后继",
    glyph: "ω+",
    phase: "ordinal",
    unit: "后继步",
    what: "ω 之后是 ω + 1、ω + 2、ω + 3…… 注意 1 + ω = ω，加法次序会影响结果。",
    mutation: "ω + n 在 n 趋向 ω 时的上确界是 ω + ω，也就是 ω·2。",
    nextNotation: "ω·n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => (p < 1 ? "ω" : `ω + ${count(p)}`),
    ordinal: omegaPlus,
  },
  {
    n: 10,
    id: "omega-mul",
    name: "乘法",
    glyph: "ω×",
    phase: "ordinal",
    unit: "倍数",
    what: "有限步 n 对应 ω·(n+2)。从 ω·2 起步，取 n→ω 的上确界得到 ω²。",
    mutation: "本路线取 sup_{n<ω} ω·(n+2)=ω²，切换到以 ω² 为起点的幂序列。",
    nextNotation: "ω^n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `ω·${count(2 + Math.floor(p))}`,
    ordinal: (p) => omegaTimes(2 + Math.floor(p)),
    argOf: (p) => 2 + Math.floor(p),
  },
  {
    n: 11,
    id: "omega-pow",
    name: "乘方",
    glyph: "ω^",
    phase: "ordinal",
    unit: "指数",
    what: "有限自然数 n 对应 ω^(n+2)，从 ω² 开始；其上确界是 ω^ω。",
    mutation: "取 sup_{n<ω} ω^(n+2)=ω^ω，切换到有限高度的 ω 指数塔序列。",
    nextNotation: "ω↑↑n",
    threshold: 0,
    rate: DRIVER_RATE,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `ω^${count(2 + Math.floor(p))}`,
    ordinal: (p) => omegaPow(2 + Math.floor(p)),
    argOf: (p) => 2 + Math.floor(p),
  },
  {
    n: 12,
    id: "omega-tetr",
    name: "迭代幂次",
    glyph: "ω↑↑",
    phase: "ordinal",
    unit: "塔高",
    what: "ω 的指数塔:ω^ω、ω^(ω^ω)、ω^(ω^(ω^ω))…… 每加一层,就跳出上一层能写的全部范围。",
    mutation:
      "有限高度 ω 指数塔构成 ε₀ 的基本序列；游戏门槛触发时以其上确界 ε₀ = φ(1,0) 作为下一检查点。这里不对超限 Knuth 箭头作外推。",
    nextNotation: "Fⁿ(ε₀)",
    // 进度就是塔高:每 1 点进度长高一层,塔高 2 → 42。门槛只有 40,所以 rate
    // 相应缩小(0.005/台/秒),总时长与旧写法(400 × 0.05)完全一致。
    threshold: 40,
    fixedThreshold: 40,
    rate: 0.005,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => `ω↑↑${omegaTowerHeight(p)}`,
    ordinal: (p) => omegaTower(omegaTowerHeight(p)),
    argOf: omegaTowerHeight,
  },
  {
    n: 13,
    id: "veblen-index",
    name: "Γ₀ 基本序列",
    glyph: "Fⁿ(ε₀)",
    phase: "ordinal",
    unit: "迭代步",
    what: "从 ε₀ 开始，每一步用 F(α) = φ_α(0) 更新当前值。Fⁿ 表示重复做 n 次。",
    mutation:
      "这列序数的上确界是 Γ₀。游戏在第 40 步切换纪元，每个有限项都小于 Γ₀。",
    nextNotation: "Γ₀",
    threshold: 40,
    fixedThreshold: 40,
    rate: 0.005,
    baseCost: 0,
    costMult: DRIVER_COST_MULT,
    maxDrivers: 0,
    render: (p) => formatOrd(gammaFundamental(p)),
    ordinal: gammaFundamental,
    argOf: (p) => Math.max(0, Math.floor(p)), // 基本序列索引 n
  },
];

/* fill in the per-rung economy from the balance constants */
for (let i = 0; i < RUNGS.length; i++) {
  const r = RUNGS[i]!;
  r.threshold = r.fixedThreshold ?? growthThreshold(i);
  r.baseCost = driverBaseCost(r.n);
  r.maxDrivers = driverLimit(r.n);
}

/* The finite base-10 examples carry their displayed argument across rungs.
 * The ordinal route starts each new exact sequence at its mathematical
 * checkpoint: ω → ω·2 → ω² → ω^ω → ε₀.
 *
 *   rung 1 加法   0           → 1,800
 *   rung 2 乘法   10·1,800    → 10·3,870      ← keeps counting
 *   rung 3 乘方   10^3,870    → 10^6,251
 *   …
 *   rung 9 ω+     ω           → ω + N
 *   rung 10 ω·    ω·2         → ω·(2+N)      → ω²
 *   rung 11 ω^    ω²          → ω^(2+N)      → ω^ω
 *
 * The two "derived" rungs (ω↑↑h and the Γ₀ fundamental sequence) are NOT
 * carrying: their argument is a tower height / sequence index, which is a
 * function of progress, not a count — and they still dominate the rung below. */
const CARRY = new Set([2, 3, 4, 5, 6, 7, 8]);
for (let i = 0; i < RUNGS.length; i++) {
  const r = RUNGS[i]!;
  // Default meter: the argument is progress; specialized ordinal rungs set
  // their exact offsets in their own literal.
  r.argOf ??= (p) => p;
  if (CARRY.has(r.n)) {
    const prev = RUNGS[i - 1]!;
    const base = (CARRY.has(prev.n) ? BASE[i - 1]! : 0) + prev.threshold;
    BASE[i] = base;
    const rawRender = r.render;
    r.render = (p) => rawRender(base + p);
    if (r.ordinal) {
      const rawOrd = r.ordinal;
      r.ordinal = (p) => rawOrd(base + p);
    }
    r.argOf = (p) => base + p;
  }
  r.argMax = r.argOf(r.threshold);
}

export const CLIMB_RUNGS: readonly Rung[] = RUNGS;
/** 阶梯总级数 */
export const CLIMB_LENGTH = RUNGS.length;
/** 最后一级(破掉它就进入纪元链) */
export const FINAL_RUNG = CLIMB_LENGTH;
/** 有限记号示例段结束于第几级(之后切换到序数主题) */
export const FINITE_LAST = RUNGS.filter((r) => r.phase === "finite").length;
/** 阶梯尽头的墙 —— Γ₀ */
export const CLIMB_WALL = "Γ₀";

/** 1-based rung lookup, clamped. */
export function rungAt(n: number): Rung {
  const i = Math.min(Math.max(Math.floor(n), 1), RUNGS.length) - 1;
  return RUNGS[i]!;
}

/** 该级的进度门槛 */
export function rungThreshold(n: number): number {
  return rungAt(n).threshold;
}

/** 该级是有限阶段还是 ω 之后 */
export function rungPhase(n: number): ClimbPhase {
  return rungAt(n).phase;
}

/** 该进度的数值写法 */
export function renderRung(n: number, progress: number): string {
  return rungAt(n).render(progress);
}

/** 仪表上显示的自变量 —— 与 `renderRung` 用的是同一个数,所以「6,250 / 9,987」
 *  正好对应读数 `10↑↑6,250`。(计数跨级连续时它 = base + progress,不再是 0。) */
export function rungArgument(n: number, progress: number): number {
  return Math.floor(rungAt(n).argOf!(progress));
}

/** 该级进度满格时的自变量(进度条右端) */
export function rungArgumentMax(n: number): number {
  return Math.floor(rungAt(n).argMax!);
}

/** 序数阶段:该进度对应的真实序数(有限阶段返回 0) */
export function ordinalRung(n: number, progress: number): Ord {
  const r = rungAt(n);
  return r.ordinal ? r.ordinal(progress) : [];
}

/** 破级时交付的记号名字 */
export function rungNotation(n: number): string {
  return rungAt(n).nextNotation;
}

/** ε₀ —— ω↑↑n 的极限,第 12 级的出口。 */
export const EPSILON_ZERO: Ord = veblenFixpoint(1);

/** 整个阶梯走完的比例(0 → 1),按「门槛」加权,让长台阶占更多份额。 */
export function climbFraction(n: number, progress: number): number {
  let total = 0;
  let done = 0;
  for (const r of RUNGS) {
    total += r.threshold;
    if (r.n < n) done += r.threshold;
    else if (r.n === n) done += Math.min(progress, r.threshold);
  }
  return total === 0 ? 0 : Math.min(1, done / total);
}

/** 有限阶段的整体进度(0 → 1):走完它就是 ω。 */
export function finiteFraction(n: number, progress: number): number {
  let total = 0;
  let done = 0;
  for (const r of RUNGS) {
    if (r.phase !== "finite") continue;
    total += r.threshold;
    if (r.n < n) done += r.threshold;
    else if (r.n === n) done += Math.min(progress, r.threshold);
  }
  return total === 0 ? 0 : Math.min(1, done / total);
}

/** ω 之后的序数阶梯上,破到第几级了(1-based,9 是 ω 之后的第一级)。 */
export function ordinalLevel(n: number): number {
  return Math.max(1, n - FINITE_LAST);
}

export { OMEGA };
