/* Pure game engine: every transition is (state) → (state, events).
 * Nothing here touches the DOM, storage, or timers (design D5).
 *
 * Two layers, one direction of travel:
 *
 *   CLIMB — the operation ladder (ops.ts). The player deploys machines on the
 *   current rung; machines push progress; progress fills; the rung *breaks*
 *   and the notation changes. The game jumps from finite operations to ω
 *   and later from finite samples of F^n(ε₀) to Γ₀, starting the era chain.
 *
 *   ERA — one endless chain of notation systems, each a ladder of rungs.
 *   Owning a rung's generator adds its term every tick; when the lead sits on
 *   a filled coefficient the route advances to the next checkpoint, or the
 *   era wall, which transcends into the next era. */
import {
  add,
  compare,
  compareHead,
  fromNumber,
  type Ord,
  type Term,
} from "../ordinal/ordinal";
import { bn, type BigNum } from "../bignum";
import { rank } from "../ordinal/rank";
import {
  ERA_BASE_RATE,
  ERA_UNIT_COST_MULT,
  MONEY_GENS,
  PULSE_CAP_TICKS,
  TICKS_PER_SECOND,
  TIER_BOOST,
  runPolicy,
  clickUpgradeCost,
  moneyGenCost,
  type RunPolicy,
} from "./config";
import { eraAt, type EraDef, type GenDef } from "./eras";
import {
  CLIMB_LENGTH,
  FINAL_RUNG,
  FINITE_LAST,
  climbFraction,
  driverCost,
  driverLimit,
  finiteFraction,
  ordinalRung,
  rungAt,
  rungIncomeMult,
  rungNotation,
  type Rung,
} from "./ops";
import type { GameState } from "./state";
import { PUZZLES } from "./puzzles";
import { openChapter, REWARD_SECONDS, speedMult, SPEED_BONUS_PERCENT, unlockedCount } from "./practice";
import { ticksUntil } from "./relay";

export type GameEvent =
  | { kind: "clicked"; money: number; advanced: boolean }
  | { kind: "bought"; what: string }
  | { kind: "checkpoint"; to: string }
  | { kind: "waypoint"; label: string }
  | { kind: "mutation"; rung: number; name: string; notation: string; mutation: string }
  | { kind: "solved"; puzzle: string; gain: BigNum }
  | { kind: "transcended"; era: number; name: string; wall: string };

export interface TickResult {
  state: GameState;
  events: GameEvent[];
  /** Purchase price before subtracting it from a potentially much larger balance. */
  spent?: BigNum;
  /** Part of spent used to deploy position machines. */
  deploymentSpent?: BigNum;
}

/* ------------------------------------------------------------------ */
/* Era resolution                                                      */
/* ------------------------------------------------------------------ */

export function eraOf(s: GameState): EraDef {
  return eraAt(s.era);
}

/** Head-equality of two terms, ignoring coefficients. */
function sameHead(x: Term, y: Term): boolean {
  return compareHead(x.head, y.head) === 0;
}

function activeEraIndex(s: GameState, era: EraDef): number {
  const lead = s.alpha[0];
  let low = 0;
  let high = era.gens.length - 1;
  while (lead && low < high) {
    const mid = (low + high + 1) >> 1;
    const term = era.gens[mid]!.increment(s.alpha, 1);
    if (compareHead(lead.head, term.head) >= 0) low = mid;
    else high = mid - 1;
  }
  return low;
}

function eraUnits(s: GameState): number {
  return 100 + s.practice.solved.length * SPEED_BONUS_PERCENT;
}

function eraEta(s: GameState, remaining: number, generators: number): number {
  if (generators <= 0) return Infinity;
  const iterations = Math.ceil(remaining / generators);
  const ticks = ticksUntil((iterations * 100 - s.sequenceCarry) / eraUnits(s), s.relay.charge);
  return ticks / TICKS_PER_SECOND;
}

/** Active era rung, coefficient and true speed, shared by the UI and auto-deploy. */
export function eraFrontier(s: GameState) {
  const era = eraOf(s);
  if (s.phase !== "era" || era.gens.length === 0) return null;
  const lead = s.alpha[0];
  const low = activeEraIndex(s, era);
  const gen = era.gens[low]!;
  const term = gen.increment(s.alpha, 1);
  const coefficient = lead && sameHead(term, lead) ? lead.coef : 0;
  const threshold = stageThreshold(s);
  const perTick = s.eraGens[low] ?? 0;
  const remaining = Math.max(0, threshold - coefficient);
  return {
    index: low, gen, term, coefficient, threshold, perTick,
    speed: perTick * TICKS_PER_SECOND * speedMult(s) * (s.relay.charge > 0 ? 2 : 1),
    fill: Math.min(1, coefficient / threshold),
    eta: eraEta(s, remaining, perTick),
  };
}

/** 0 → 1 across the current era's ladder (wall meter). */
export function eraProgress(s: GameState): number {
  const frontier = eraFrontier(s);
  return frontier ? (frontier.index + frontier.fill) / eraOf(s).gens.length : 0;
}

/* ------------------------------------------------------------------ */
/* Climb meters                                                        */
/* ------------------------------------------------------------------ */

/** The rung the player is standing on. */
export function currentRung(s: GameState): Rung {
  return rungAt(s.rung);
}

/** 当前这一级已经填了多少(0 → 1)。 */
export function rungFraction(s: GameState): number {
  const rung = currentRung(s);
  return rung.threshold <= 0 ? 0 : Math.min(1, s.rungProgress / rung.threshold);
}

/** The single "how far along am I" meter the UI reads. */
export function approach(s: GameState): number {
  return s.phase === "era" ? eraProgress(s) : climbFraction(s.rung, s.rungProgress);
}

/** 逼近 ω 的进度:阶梯走完就是 1,进了纪元链则永远停在 1(ω 已经到达)。 */
export function omegaApproach(s: GameState): number {
  return s.phase === "era" ? 1 : finiteFraction(s.rung, s.rungProgress);
}

/** Asymptotic approach to the absolute infinite Ω — never reaches 1. */
export function absoluteApproach(s: GameState): number {
  if (s.phase === "climb") return 0;
  const distance = s.era - 1 + eraProgress(s);
  return Math.min(1 - Number.EPSILON, distance / (100 + distance));
}

/** The current position written in the notation the climb has reached. */
export function climbValue(s: GameState): string {
  if (s.phase === "era") return "";
  return rungAt(s.rung).render(s.rungProgress);
}

/* ------------------------------------------------------------------ */
/* Economy                                                             */
/* ------------------------------------------------------------------ */

/** Economy reward for the current game checkpoint. */
export function positionMult(s: GameState): BigNum {
  if (s.phase === "era") {
    const group = Math.floor(activeEraIndex(s, eraOf(s)) / 4);
    const exponent = s.era === 1 ? 124 + 4 * group : s.era === 2 ? 176 + 4 * group
      : 188 + 4 * Math.min(12, s.era - 3 + group);
    return bn(2).pow(exponent);
  }
  const rung = currentRung(s);
  const frac = rung.threshold <= 0 ? 0 : Math.min(1, s.rungProgress / rung.threshold);
  // 破级是一次 ×16 的突变;一级之内再缓慢抬升到 ×1.5,让进度条有推力
  return bn(rungIncomeMult(s.rung) * (1 + 0.5 * frac));
}

export function prestigeMult(s: GameState): number {
  return 1 + 2 * s.transcends;
}

function policyOf(s: GameState): RunPolicy | null {
  return runPolicy(s.policy) ?? runPolicy(s.axiom);
}

export function stageThreshold(s: GameState): number {
  return eraOf(s).threshold * (policyOf(s)?.thresholdMult ?? 1);
}

/** currency per second (the position bridge lives here) */
export function moneyRate(s: GameState): BigNum {
  return moneyBreakdown(s).total;
}

/** The income chain, item by item — the shop shows this so every purchase's
 *  effect is visible: 底数 × 位置奖励 × 周目 × 策略 = 总产出. */
export interface MoneyBreakdown {
  /** 机器贡献的底数(货币/秒,未经任何倍率) */
  base: number;
  /** Current checkpoint reward in the authored game route. */
  position: BigNum;
  prestige: number;
  policy: number;
  total: BigNum;
}

export function moneyBreakdown(s: GameState): MoneyBreakdown {
  // Both phases are self-starting even if the player never opens the shop.
  let base = s.phase === "era" ? ERA_BASE_RATE : 1;
  for (let i = 0; i < MONEY_GENS.length; i++) {
    const count = s.gens[i] ?? 0;
    if (count <= 0) continue;
    const next = s.gens[i + 1] ?? 0;
    const boost = 1 + TIER_BOOST * next;
    base += MONEY_GENS[i]!.baseRate * count * boost;
  }
  const prestige = prestigeMult(s);
  const policy = policyOf(s)?.moneyMult ?? 1;
  const position = positionMult(s);
  return { base, position, prestige, policy, total: bn(base).mul(prestige).mul(policy).mul(position) };
}

export type BuyAmount = 1 | 10 | "max";

/** Sum the rounded unit prices in purchase order. At these multipliers even
 * the maximum finite quote has fewer than 5,100 terms. */
export function quoteMoneyGen(s: GameState, tier: number, amount: BuyAmount) {
  if (!MONEY_GENS[tier]) return null;
  const owned = s.gens[tier] ?? 0;
  let cost = bn(0);
  let count = 0;
  while (amount === "max" || count < amount) {
    const price = moneyGenCost(tier, owned + count);
    if (!Number.isFinite(price)) break;
    const total = cost.add(price);
    if (amount === "max" && total.gt(s.money)) break;
    cost = total;
    count++;
  }
  // An unaffordable Max quote shows the cost of the first unit.
  if (amount === "max" && count === 0) {
    const first = moneyGenCost(tier, owned);
    if (!Number.isFinite(first)) return null;
    return { cost: bn(first), count: 1, affordable: false };
  }
  if (count === 0 || (amount !== "max" && count !== amount)) return null;
  return { cost, count, affordable: s.money.gte(cost) };
}

export interface MoneyGenPreview {
  current: BigNum;
  afterPurchase: BigNum;
  increase: BigNum;
}

/** Income from the selected batch, including tier boosts and all active multipliers. */
export function previewMoneyGen(s: GameState, tier: number, amount = 1): MoneyGenPreview {
  const current = moneyRate(s);
  if (!MONEY_GENS[tier]) return { current, afterPurchase: current, increase: bn(0) };
  const gens = [...s.gens];
  gens[tier] = (gens[tier] ?? 0) + amount;
  const afterPurchase = moneyRate({ ...s, gens });
  return { current, afterPurchase, increase: afterPurchase.sub(current) };
}

/** Compare the time to earn back a purchase at the current multipliers.
 * This projection buys nothing. The purchase action always requotes. */
export function shopOffers(s: GameState, amount: BuyAmount) {
  const offers = MONEY_GENS.map((_, tier) => {
    const quote = quoteMoneyGen(s, tier, amount);
    if (!quote) return null;
    const { increase } = previewMoneyGen(s, tier, quote.count);
    const payback = increase.gt(0) ? quote.cost.div(increase) : null;
    return { ...quote, increase, payback };
  });
  const affordable = offers.flatMap(offer => offer?.affordable && offer.payback ? [offer.payback] : []);
  const fastest = affordable.length > 1 ? affordable.reduce((a, b) => a.lt(b) ? a : b) : null;
  return offers.map(offer => offer && { ...offer, fastest: !!(offer.affordable && fastest && offer.payback?.eq(fastest)) });
}

/** 手动算力:点击一次的收入。刻意不随位置桥增长 —— 手点只能启动机器。 */
export function clickValue(s: GameState): number {
  return s.clickLevel * prestigeMult(s) * (policyOf(s)?.clickMult ?? 1);
}

/* ------------------------------------------------------------------ */
/* Climb transitions                                                   */
/* ------------------------------------------------------------------ */

/** 当前这一级每秒推进多少进度。 */
function baseRungRate(s: GameState): number {
  if (s.phase !== "climb") return 0;
  const rung = currentRung(s);
  return rung.rate * Math.min(s.drivers, rung.maxDrivers) * speedMult(s);
}

export function rungRate(s: GameState): number {
  return baseRungRate(s) * (s.relay.charge > 0 ? 2 : 1);
}

/** Seconds to the next break with the current fleet, including boost expiry. */
export function rungEta(s: GameState): number {
  const speed = baseRungRate(s);
  if (speed <= 0) return Infinity;
  const remaining = currentRung(s).threshold - s.rungProgress;
  return ticksUntil(remaining * TICKS_PER_SECOND / speed, s.relay.charge) / TICKS_PER_SECOND;
}

export function isAdvancing(s: GameState): boolean {
  if (s.phase === "climb") return s.drivers > 0;
  return !s.pendingAxiom && (s.eraGens[activeEraIndex(s, eraOf(s))] ?? 0) > 0;
}

/** 下一台机器的价格。 */
export function nextDriverCost(s: GameState): number {
  return driverCost(s.rung, s.drivers);
}

/** 这一级还能再放几台机器。 */
export function driversLeft(s: GameState): number {
  return Math.max(0, driverLimit(s.rung) - s.drivers);
}

/** 能不能买得起下一台。 */
export function canBuyDriver(s: GameState): boolean {
  return s.phase === "climb" && driversLeft(s) > 0 && s.money.gte(nextDriverCost(s));
}

export function buyDriver(s: GameState): TickResult {
  if (!canBuyDriver(s)) return { state: s, events: [] };
  const next: GameState = { ...s };
  const spent = bn(nextDriverCost(s));
  next.money = s.money.sub(spent);
  next.drivers = s.drivers + 1;
  return { state: next, spent, events: [{ kind: "bought", what: `${currentRung(s).name} 机器` }] };
}

/** Buy machines until the money runs out (or the rung's limit is hit). */
export function buyDriverMax(s: GameState): TickResult {
  if (!canBuyDriver(s)) return { state: s, events: [] };
  let cur = s;
  let bought = 0;
  let spent = bn(0);
  do {
    const cost = nextDriverCost(cur);
    spent = spent.add(cost);
    cur = { ...cur, money: cur.money.sub(cost), drivers: cur.drivers + 1 };
    bought++;
  } while (canBuyDriver(cur));
  return { state: cur, spent, events: [{ kind: "bought", what: `${currentRung(s).name} 机器 ×${bought}` }] };
}

// A multi-tick step is used only within a single unchanged deployment.
function tickClimb(s: GameState, ticks = 1): TickResult {
  const events: GameEvent[] = [];
  const next: GameState = { ...s };

  const rung = currentRung(s);
  const boosted = Math.min(ticks, s.relay.charge);
  const gain = baseRungRate(s) * (ticks + boosted) / TICKS_PER_SECOND;
  if (gain > 0) {
    if (boosted) next.relay = { ...s.relay, charge: s.relay.charge - boosted };
    // The smallest step (tower height, 1% bonus) is 0.000005. Snap to
    // millionths so ten 0.1 increments display 1 and a full bar really breaks.
    next.rungProgress = Math.min(rung.threshold, Math.round((s.rungProgress + gain) * 1e6) / 1e6);
  }
  // α 在爬升阶段是推导出来的:它不是被累加的,而是「当前记号的读数」
  next.alpha = ordinalRung(s.rung, next.rungProgress);

  if (next.rungProgress >= rung.threshold) {
    const broken = rung.n;
    const delivered = rungNotation(broken);
    events.push({
      kind: "mutation",
      rung: broken,
      name: rung.name,
      notation: delivered,
      mutation: rung.mutation,
    });
    next.rungProgress = 0;
    if (broken >= FINAL_RUNG) {
      // Γ₀ is the handoff into the ψ era.
      const to = 1;
      const nextEra = eraAt(to);
      next.drivers = 0;
      next.phase = "era";
      next.era = to;
      next.eraGens = nextEra.gens.map(() => 0);
      next.transcends = s.transcends + 1;
      next.pendingAxiom = !s.autoDeploy;
      next.alpha = nextEra.startAlpha;
      next.rung = CLIMB_LENGTH;
      events.push({ kind: "transcended", era: to, name: nextEra.name, wall: delivered });
    } else {
      next.rung = broken + 1;
      next.drivers = Math.min(s.drivers, driverLimit(next.rung));
      next.alpha = ordinalRung(next.rung, 0);
    }
    openChapter(s, next);
  }

  return { state: next, events };
}

/* ------------------------------------------------------------------ */
/* Era transitions                                                     */
/* ------------------------------------------------------------------ */

/** owned rung indices, highest first */
function ownedRungs(s: GameState): number[] {
  const out: number[] = [];
  for (let j = s.eraGens.length - 1; j >= 0; j--) {
    if ((s.eraGens[j] ?? 0) > 0) out.push(j);
  }
  return out;
}

/** cost of the next unit of era generator idx */
export function eraGenCost(s: GameState, idx: number, extra = 0): number {
  const gen = eraOf(s).gens[idx];
  if (!gen) return Number.POSITIVE_INFINITY;
  const owned = s.eraGens[idx] ?? 0;
  return Math.ceil(gen.cost * Math.pow(ERA_UNIT_COST_MULT, owned + extra));
}

/** Zero selects the existing one-at-a-time purchase. Other values are seconds. */
export const ERA_TARGETS = [0, 60, 10, 1] as const;
export type EraTarget = typeof ERA_TARGETS[number];

/** Invert the same discrete, boosted clock as tickEra. A plan quotes only
 * the extra generators required to meet the target at the current frontier. */
export function quoteEraDeployment(s: GameState, target: EraTarget) {
  const active = eraFrontier(s);
  if (!active || !ERA_TARGETS.includes(target)) return null;
  const remaining = Math.max(0, active.threshold - active.coefficient);
  const ticks = target * TICKS_PER_SECOND;
  const work = (ticks + Math.min(ticks, s.relay.charge)) * eraUnits(s) + s.sequenceCarry;
  const iterations = Math.floor(work / 100);
  const needed = target === 0 ? active.perTick + 1 : Math.ceil(remaining / iterations);
  const count = Math.max(0, needed - active.perTick);
  let cost = bn(0);
  for (let i = 0; i < count; i++) {
    const price = eraGenCost(s, active.index, i);
    if (!Number.isFinite(price)) return null;
    cost = cost.add(price);
  }
  return {
    index: active.index, count, cost, needed, iterations, remaining,
    affordable: !s.pendingAxiom && count > 0 && s.money.gte(cost),
    eta: eraEta(s, remaining, active.perTick + count),
  };
}

function tickEra(s: GameState, ticks = 1): TickResult {
  const events: GameEvent[] = [];
  const next: GameState = { ...s };

  const era = eraOf(s);
  const owned = ownedRungs(next);

  // Passed generators can still write a tail. They must never burn a boost
  // when no generator is advancing the current leading coefficient.
  const boosted = s.relay.charge && isAdvancing(s) ? Math.min(ticks, s.relay.charge) : 0;
  if (boosted) next.relay = { ...s.relay, charge: s.relay.charge - boosted };
  const units = s.sequenceCarry + (owned.length ? eraUnits(s) : 100) * (ticks + boosted);
  const iterations = Math.floor(units / 100);
  next.sequenceCarry = units % 100;
  let alpha = next.alpha;
  // All generators have fixed heads. The highest term absorbs all lower
  // terms from earlier iterations, so only the final tail survives.
  for (const j of owned) {
    const count = next.eraGens[j]! * (j === owned[0] ? iterations : 1);
    alpha = add(alpha, [era.gens[j]!.increment(alpha, count)]);
  }
  next.alpha = alpha;

  // Only the leading owned generator can meet the checkpoint threshold.
  const threshold = stageThreshold(s);
  for (const j of owned) {
    const gen: GenDef = era.gens[j]!;
    if (!gen.thresholdReached(next.alpha, threshold)) continue;
    if (gen.wall) {
      const to = s.era + 1;
      const nextEra = eraAt(to);
      next.era = to;
      next.eraGens = nextEra.gens.map(() => 0);
      next.transcends = s.transcends + 1;
      next.pendingAxiom = !s.autoDeploy;
      next.sequenceCarry = 0;
      next.alpha = nextEra.startAlpha;
      events.push({ kind: "transcended", era: to, name: nextEra.name, wall: era.wallName });
      openChapter(s, next);
    } else {
      next.alpha = gen.nextCheckpoint(next.alpha);
      const destination = era.gens[j + 1]!;
      events.push({ kind: "checkpoint", to: destination.name });
      if (destination.waypoint) events.push({ kind: "waypoint", label: destination.waypoint });
    }
    break;
  }

  return { state: next, events };
}

/** Price of the next main-line purchase, even if it belongs to the next node. */
function mainlineReserve(s: GameState, frontier: ReturnType<typeof eraFrontier>): number {
  if (frontier) {
    if (!frontier.perTick) return eraGenCost(s, frontier.index);
    return eraOf(s).gens[frontier.index + 1]?.cost ?? eraAt(s.era + 1).gens[0]!.cost;
  }
  if (driversLeft(s)) return nextDriverCost(s);
  if (s.rung >= FINAL_RUNG) return eraAt(1).gens[0]!.cost;
  const next = s.rung + 1;
  return s.drivers < driverLimit(next) ? driverCost(next, s.drivers) : 0;
}

/** Base income added by one unit, including its effect on the tier below. */
export function marginalBase(gens: number[], tier: number): number {
  const own = MONEY_GENS[tier]!.baseRate * (1 + TIER_BOOST * (gens[tier + 1] ?? 0));
  return own + (tier > 0 ? MONEY_GENS[tier - 1]!.baseRate * (gens[tier - 1] ?? 0) * TIER_BOOST : 0);
}

/** Pick one affordable unit by marginal payback, after protecting the main line. */
function surplusOffer(s: GameState, frontier: ReturnType<typeof eraFrontier>) {
  const reserve = bn(mainlineReserve(s, frontier));
  const budget = s.money.sub(reserve);
  let best = -1;
  let fastest = Infinity;
  let minimum = Infinity;
  for (let tier = 0; tier < MONEY_GENS.length; tier++) {
    const price = moneyGenCost(tier, s.gens[tier] ?? 0);
    if (!Number.isFinite(price)) continue;
    minimum = Math.min(minimum, price);
    // Compare against the full requirement too, particularly for a tiny shop
    // price next to a late-game reserve which exceeds currency precision.
    if (budget.lt(price)) continue;
    const candidate = price / marginalBase(s.gens, tier);
    if (candidate < fastest) {
      best = tier;
      fastest = candidate;
    }
  }
  return { best, nextBudget: Number.isFinite(minimum) ? reserve.add(minimum) : null };
}

/** Advance only deployed machines. A pulse uses the same threshold and relay rules. */
export function advancePosition(s: GameState): TickResult {
  if (s.pendingAxiom) return { state: { ...s }, events: [] };
  return s.phase === "era" ? tickEra(s) : tickClimb(s);
}

export function checkpointEta(s: GameState): number {
  if (s.pendingAxiom) return Infinity;
  return eraFrontier(s)?.eta ?? rungEta(s);
}

/** Position and purchases only. Offline play credits its own discounted income. */
export function stepPosition(s: GameState): TickResult {
  if (!s.autoDeploy || s.pendingAxiom) return advancePosition(s);
  let frontier = eraFrontier(s);
  let deployment: TickResult | undefined;
  if (s.phase === "climb") {
    deployment = buyDriverMax(s);
  } else if (frontier && !frontier.perTick) {
    // Start each checkpoint with one unit. Extra machines stay optional.
    deployment = buyEraGen(s, frontier.index);
  }
  let input = deployment?.state ?? s;
  let investment: TickResult | undefined;
  if (s.autoInvest) {
    if (deployment?.spent && frontier) frontier = eraFrontier(input);
    const offer = surplusOffer(input, frontier);
    if (offer.best >= 0) {
      investment = buyMoneyGen(input, offer.best);
      input = investment.state;
    }
  }
  const result = advancePosition(input);
  result.deploymentSpent = deployment?.spent;
  result.spent = deployment?.spent && investment?.spent
    ? deployment.spent.add(investment.spent) : deployment?.spent ?? investment?.spent;
  return result;
}

/** Skip a quiet interval, leaving purchases and breakthroughs to stepPosition.
 * The mean of the pre-tick rates is exact on a linear climb. An era span is
 * accepted only while the whole interval uses the same rank multiplier. */
export function idleSpan(s: GameState, limit: number, efficiency: number) {
  if (s.pendingAxiom || limit < 2) return null;
  const climb = s.phase === "climb";
  const frontier = eraFrontier(s);
  const eta = frontier?.eta ?? rungEta(s);
  let ticks = Math.min(limit, Math.round(eta * TICKS_PER_SECOND) - 1);
  if (s.relay.charge && Number.isFinite(eta)) ticks = Math.min(ticks, s.relay.charge);
  const price = !s.autoDeploy ? 0 : frontier
    ? frontier.perTick ? 0 : eraGenCost(s, frontier.index)
    : driversLeft(s) ? nextDriverCost(s) : 0;
  let budget = price ? bn(price) : null;
  if (s.autoDeploy && s.autoInvest) {
    const offer = surplusOffer(s, frontier);
    if (offer.best >= 0) return null;
    if (offer.nextBudget && (!budget || offer.nextBudget.lt(budget))) budget = offer.nextBudget;
  }
  if (ticks < 2) return null;
  if (budget && s.money.gte(budget)) {
    // The shop price can be below BigNum resolution at the reserve.
    return null;
  }
  if (!price && !Number.isFinite(eta) && (climb || !s.eraGens.some(Boolean))) return null;

  const step = climb ? rungRate(s) / TICKS_PER_SECOND : 0;
  const rateAt = (i: number) => moneyRate(step ? { ...s, rungProgress: s.rungProgress + i * step } : s);
  if (budget && budget.gt(s.money)) {
    // Even at the maximum rate in this span we can't buy before this tick.
    const maxIncome = rateAt(ticks - 1).mul(efficiency / TICKS_PER_SECOND);
    ticks = Math.min(ticks, Math.floor(budget.sub(s.money).div(maxIncome).toNumber()));
    if (ticks < 2) return null;
  }
  const result = climb ? tickClimb(s, ticks) : tickEra(s, ticks);
  if (result.events.length) return null;
  const rate = rateAt((ticks - 1) / 2);
  if (!climb && !moneyRate(result.state).eq(rate)) return null;
  return { state: result.state, ticks, rate };
}

export function tick(s: GameState): TickResult {
  const step = stepPosition(s);
  step.state.money = step.state.money.add(moneyRate(s).div(TICKS_PER_SECOND));
  step.state.pulseTicks = Math.min(PULSE_CAP_TICKS, s.pulseTicks + 1);
  return step;
}

/** Online ETA with no further input. Reuse the same event boundaries as
 * offline catch-up, without the offline income discount. Once a fleet is
 * full the remaining time follows directly from its speed. */
export function climbForecast(start: GameState) {
  if (start.phase !== "climb" || !start.autoDeploy || start.pendingAxiom || !driversLeft(start)) {
    return { eta: rungEta(start), deployment: Infinity };
  }
  let s = start;
  let elapsed = 0;
  let deployment = Infinity;
  while (s.phase === "climb" && s.rung === start.rung && driversLeft(s)) {
    const span = idleSpan(s, 3600 * TICKS_PER_SECOND, 1);
    if (span) {
      s = { ...span.state, money: span.state.money.add(span.rate.mul(span.ticks / TICKS_PER_SECOND)) };
      elapsed += span.ticks;
    } else {
      const result = tick(s);
      s = result.state;
      elapsed++;
      if (result.deploymentSpent && !Number.isFinite(deployment)) deployment = elapsed / TICKS_PER_SECOND;
    }
  }
  const remaining = s.phase === "climb" && s.rung === start.rung ? rungEta(s) : 0;
  return { eta: Math.round(elapsed + remaining * TICKS_PER_SECOND) / TICKS_PER_SECOND, deployment };
}

export function toggleAutoDeploy(s: GameState): GameState {
  return { ...s, autoDeploy: !s.autoDeploy };
}

/** Calculates and rewards a move atomically. Replays never pay twice. */
export function playMove(s: GameState, move: number): TickResult {
  if (!Number.isInteger(move) || s.practice.selected >= unlockedCount(s)) return { state: s, events: [] };
  const p = PUZZLES[s.practice.selected];
  const current = p?.view(s.practice.moves);
  if (!p || !current?.available[move]) return { state: s, events: [] };
  const moves = [...s.practice.moves, move];
  const practice = { ...s.practice, moves };
  const next = { ...s, practice };
  if (!p.view(moves)?.solved) return { state: next, events: [] };
  practice.lastSolutions = { ...practice.lastSolutions, [practice.selected]: moves };
  if (practice.solved.includes(practice.selected)) return { state: next, events: [] };
  const gain = moneyRate(s).mul(REWARD_SECONDS);
  practice.solved = [...practice.solved, practice.selected];
  next.money = s.money.add(gain);
  return { state: next, events: [{ kind: "solved", puzzle: p.title, gain }] };
}

/* ------------------------------------------------------------------ */
/* Player actions                                                      */
/* ------------------------------------------------------------------ */

export function click(s: GameState): TickResult {
  const events: GameEvent[] = [];
  const next: GameState = { ...s };
  const gain = clickValue(s);
  next.money = next.money.add(gain);
  if (s.phase === "era") {
    // right successor α+1: climbs the fine structure on top of any limit
    // (ω → ω+1 → ω+2 …); never absorbed — absorption belongs to the limits.
    next.alpha = add(s.alpha, fromNumber(1));
    events.push({ kind: "clicked", money: gain, advanced: true });
  } else {
    // 阶梯阶段手点不推进位置 —— 位置只能靠机器算出来
    events.push({ kind: "clicked", money: gain, advanced: false });
  }
  return { state: next, events };
}

export function buyMoneyGen(s: GameState, tier: number, amount: BuyAmount = 1): TickResult {
  const quote = quoteMoneyGen(s, tier, amount);
  if (!quote?.affordable) return { state: s, events: [] };
  const next: GameState = { ...s, gens: [...s.gens], money: s.money.sub(quote.cost) };
  next.gens[tier] = (next.gens[tier] ?? 0) + quote.count;
  const what = MONEY_GENS[tier]!.name + (quote.count > 1 ? " ×" + quote.count : "");
  return { state: next, spent: quote.cost, events: [{ kind: "bought", what }] };
}

/** Has the climb reached rung idx's position? (rung 0 is always open.) */
export function rungReached(s: GameState, idx: number): boolean {
  if (!Number.isInteger(idx) || idx < 0 || s.phase !== "era") return false;
  if (idx === 0) return true;
  const gen = eraOf(s).gens[idx];
  if (!gen) return false;
  const lead = s.alpha;
  if (lead.length === 0) return false;
  const rungTerm = gen.increment(lead, 1);
  return (
    compare([{ head: lead[0]!.head, coef: 1 }], [{ head: rungTerm.head, coef: 1 }]) >= 0
  );
}

/** era rung generators: a rung opens only once the position has reached it */
export function buyEraGen(s: GameState, idx: number, target: EraTarget = 0): TickResult {
  if (s.phase !== "era" || s.pendingAxiom) return { state: s, events: [] };
  const era = eraOf(s);
  const gen = era.gens[idx];
  if (!gen) return { state: s, events: [] };
  if (!rungReached(s, idx)) return { state: s, events: [] };
  const plan = target === 0 ? null : quoteEraDeployment(s, target);
  if (target !== 0 && (!plan?.affordable || plan.index !== idx)) return { state: s, events: [] };
  const single = eraGenCost(s, idx);
  if (!Number.isFinite(single) || s.money.lt(single)) return { state: s, events: [] };
  const count = plan?.count ?? 1;
  const cost = plan?.cost ?? bn(single);
  const next: GameState = { ...s, eraGens: [...s.eraGens] };
  next.money = next.money.sub(cost);
  next.eraGens[idx] = (next.eraGens[idx] ?? 0) + count;
  const what = gen.name + (count > 1 ? " ×" + count : "");
  return { state: next, spent: cost, events: [{ kind: "bought", what }] };
}

export function buyClickUpgrade(s: GameState): TickResult {
  const cost = clickUpgradeCost(s.clickLevel);
  if (!Number.isFinite(cost) || s.money.lt(cost)) return { state: s, events: [] };
  const next: GameState = { ...s };
  next.money = next.money.sub(cost);
  next.clickLevel += 1;
  return { state: next, spent: bn(cost), events: [{ kind: "bought", what: "手动算力 +1" }] };
}

/** Select a run policy, including the unmodified baseline. */
export function setAxiom(s: GameState, id: string | null): GameState {
  const policy = runPolicy(id)?.id ?? null;
  if (id !== null && policy === null) return s;
  return { ...s, policy, axiom: policy, pendingAxiom: false };
}

/** Wall comparison. Waiting for the first generator doesn't spend a relay charge. */
export function previewAxiom(s: GameState, id: string | null) {
  if (s.phase !== "era" || (id !== null && !runPolicy(id))) return null;
  const next = setAxiom(s, id);
  const plan = quoteEraDeployment(next, 0);
  if (!plan) return null;
  const income = moneyRate(next);
  const wait = plan.affordable ? 0 : plan.cost.sub(next.money).div(income).toNumber();
  return { income, wait, threshold: stageThreshold(next), eta: plan.eta, cost: plan.cost };
}

/* ------------------------------------------------------------------ */
/* Leaderboard score bridge                                            */
/* ------------------------------------------------------------------ */

/** Monotone magnitude for the leaderboard. While climbing the position is a
 *  notation, not an ordinal, so we report the climb's own rank:
 *  the finite ladder fills [0, 5) — strictly below rank(ω) = 5 — and the
 *  ω-side ladder fills [5, 1026) — strictly below rank(Γ₀). Crossing a
 *  mutation is therefore always a visible jump. */
export function progressRank(s: GameState): number {
  if (s.phase === "era") {
    // The approximate income rank can collide or decrease at a notation
    // change. Score each authored rung inside its own ordered interval.
    if (s.era < 1 || !Number.isInteger(s.era)) return rank(s.alpha);
    const floor = rank(eraAt(s.era).startAlpha);
    const ceiling = rank(eraAt(s.era + 1).startAlpha);
    return floor + (ceiling - floor) * eraProgress(s);
  }
  const rung = currentRung(s);
  if (rung.phase === "finite") return finiteFraction(s.rung, s.rungProgress) * 4.9;
  const span = CLIMB_LENGTH - FINITE_LAST; // the ω-side rungs
  const level = s.rung - FINITE_LAST;
  const frac = rung.threshold <= 0 ? 0 : Math.min(1, s.rungProgress / rung.threshold);
  return 5 + ((level - 1 + frac) / span) * 1020;
}
