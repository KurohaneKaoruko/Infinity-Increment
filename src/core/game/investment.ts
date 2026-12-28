import { bn, type BigNum } from "../bignum";
import { MONEY_GENS, moneyGenCost } from "./config";
import { driversLeft, eraFrontier, eraGenCost, marginalBase, moneyBreakdown, moneyRate, nextDriverCost, type TickResult } from "./engine";
import type { GameState } from "./state";

export const BUDGET_SHARES = [10, 25, 50, 100] as const;
export const PAYBACK_MINUTES = [1, 5, 10, 30] as const;
export type BudgetShare = typeof BUDGET_SHARES[number];
export type PaybackMinutes = typeof PAYBACK_MINUTES[number];

/** Greedy, not a global optimum. Re-evaluate marginal payback after every unit.
 * Lock the wallet at preview time so idling never adds items to a pending order. */
export function planInvestment(s: GameState, share: BudgetShare, minutes: PaybackMinutes) {
  const { total: current, base } = moneyBreakdown(s);
  const ceiling = current.div(base).mul(minutes * 60);
  const budget = s.money.mul(share / 100);
  const gens = MONEY_GENS.map((_, i) => s.gens[i] ?? 0);
  const counts = gens.map(() => 0);
  const prices = gens.map((count, i) => moneyGenCost(i, count));
  const costs = gens.map(() => bn(0));
  const steps: number[] = [];
  let cost = bn(0);
  let nextCost: BigNum | null = null;
  let refreshAt: BigNum | null = null;
  for (;;) {
    let best = -1;
    let fastest = Infinity;
    nextCost = null;
    for (let i = 0; i < gens.length; i++) {
      const price = prices[i]!;
      if (!Number.isFinite(price)) continue;
      const ratio = price / marginalBase(gens, i);
      if (ratio >= fastest || ceiling.lt(ratio)) continue;
      const required = cost.add(price);
      if (required.gt(budget)) {
        // A faster unit skipped at an earlier step can become affordable
        // before there is enough to append a unit to the finished batch.
        if (!refreshAt || required.lt(refreshAt)) refreshAt = required;
        if (!nextCost || nextCost.gt(price)) nextCost = bn(price);
        continue;
      }
      fastest = ratio;
      best = i;
    }
    if (best < 0) break;
    const price = prices[best]!;
    cost = cost.add(price);
    costs[best] = costs[best]!.add(price);
    gens[best] = gens[best]! + 1;
    prices[best] = moneyGenCost(best, gens[best]!);
    counts[best] = counts[best]! + 1;
    steps.push(best);
  }
  const after = moneyRate({ ...s, gens });
  const increase = after.sub(current);
  const payback = increase.gt(0) ? cost.div(increase) : null;
  return { share, minutes, budget, count: steps.length, counts, cost, costs, gens, steps, current, after, increase, payback, nextCost, refreshAt };
}

export type Investment = ReturnType<typeof planInvestment>;

/** Estimate the effect on the next purchase at today's rates. Once an era
 * rung is running, adding a second generator is entirely optional. */
export function deploymentWait(s: GameState, order: Investment) {
  const frontier = eraFrontier(s);
  const price = frontier ? eraGenCost(s, frontier.index) : driversLeft(s) ? nextDriverCost(s) : 0;
  if (!price || !Number.isFinite(price) || !order.count || s.pendingAxiom) return null;
  const before = Math.max(0, bn(price).sub(s.money).div(order.current).toNumber());
  const after = Math.max(0, bn(price).sub(s.money.sub(order.cost)).div(order.after).toNumber());
  return { before, after, automatic: s.autoDeploy && !frontier?.perTick };
}

/** A long-running era can afford thousands of shop units. The quoted batch
 * stays valid until the budget reaches the next price or income changes. */
export function quickInvestment(s: GameState, previous?: Investment) {
  if (previous && previous.share === 50 && previous.minutes === 10 &&
      previous.counts.every((n, i) => (s.gens[i] ?? 0) + n === previous.gens[i]) &&
      moneyRate(s).eq(previous.current)) {
    const budget = s.money.mul(0.5);
    if (budget.gte(previous.budget) && (!previous.refreshAt || budget.lt(previous.refreshAt))) {
      return previous;
    }
  }
  return planInvestment(s, 50, 10);
}

/** Confirm the exact batch displayed. Never transfer an old order to another
 * balance, inventory or price schedule without checking the budget and prices. */
export function buyInvestment(s: GameState, order: Investment): TickResult {
  const decline = { state: s, events: [] };
  if (!order.count || s.pendingAxiom || !BUDGET_SHARES.includes(order.share) ||
      !PAYBACK_MINUTES.includes(order.minutes) || order.cost.gt(s.money.mul(order.share / 100))) return decline;
  const gens = MONEY_GENS.map((_, i) => s.gens[i] ?? 0);
  const { total, base } = moneyBreakdown(s);
  const ceiling = total.div(base).mul(order.minutes * 60);
  let cost = bn(0);
  for (const i of order.steps) {
    if (!Number.isInteger(i) || !MONEY_GENS[i]) return decline;
    const price = moneyGenCost(i, gens[i]!);
    if (!Number.isFinite(price) || ceiling.lt(price / marginalBase(gens, i))) return decline;
    cost = cost.add(price);
    gens[i] = gens[i]! + 1;
  }
  if (order.steps.length !== order.count || !cost.eq(order.cost) || cost.gt(order.budget) ||
      gens.some((value, i) => value !== order.gens[i] || value !== (s.gens[i] ?? 0) + order.counts[i]!)) return decline;
  return { state: { ...s, gens, money: s.money.sub(cost) }, spent: cost,
    events: [{ kind: "bought", what: "组合购买 ×" + order.count }] };
}
