import { describe, expect, it } from "vitest";
import { bn } from "../bignum";
import { MONEY_GENS } from "./config";
import { buyMoneyGen, climbForecast, moneyRate, nextDriverCost, previewMoneyGen, quoteMoneyGen } from "./engine";
import { eraAt } from "./eras";
import { BUDGET_SHARES, PAYBACK_MINUTES, buyInvestment, deploymentWait, planInvestment, quickInvestment } from "./investment";
import { initialState, toSave, type GameState } from "./state";

const funded = (money: number | string): GameState => ({ ...initialState(), money: bn(money) });

describe("一键增产与自动部署", () => {
  it("compares the same next machine before and after the quoted spend", () => {
    for (const rung of [2, 3]) {
      const s = { ...funded(100), rung };
      const order = quickInvestment(s);
      const change = deploymentWait(s, order)!;
      const bought = buyInvestment(s, order).state;
      expect(change.automatic).toBe(true);
      expect(change.before).toBeCloseTo((nextDriverCost(s) - 100) / moneyRate(s).toNumber());
      expect(change.after).toBeCloseTo((nextDriverCost(s) - 50) / moneyRate(bought).toNumber());
      expect(change.after > change.before).toBe(rung === 2);
      expect(climbForecast(bought).deployment > climbForecast(s).deployment).toBe(rung === 2);
    }
  });

  it("reserves a funded machine, leaving manual purchases and full fleets alone", () => {
    const s = { ...funded(111), rung: 2 };
    const order = quickInvestment(s);
    const change = deploymentWait(s, order)!;
    expect(change.before).toBe(0);
    expect(change.after).toBeGreaterThan(0);
    expect(deploymentWait({ ...s, autoDeploy: false }, order)?.automatic).toBe(false);
    expect(deploymentWait({ ...s, drivers: 9 }, order)).toBeNull();
    expect(deploymentWait(s, quickInvestment(funded(99)))).toBeNull();
  });

  it("protects only the starter on each era rung", () => {
    const s: GameState = { ...funded('8e42'), phase: 'era', era: 1, transcends: 1, alpha: eraAt(1).startAlpha, rung: 13 };
    const order = quickInvestment(s);
    expect(deploymentWait(s, order)?.automatic).toBe(true);
    expect(deploymentWait({ ...s, eraGens: [1] }, order)?.automatic).toBe(false);
    expect(deploymentWait({ ...s, pendingAxiom: true }, order)).toBeNull();
  });

  it("uses a stable quote until a better mix becomes affordable, even midway through a batch", () => {
    const s = { ...funded(2000), rung: 2 };
    const order = quickInvestment(s);
    expect(order.counts[1]).toBe(0);
    expect(quickInvestment({ ...s, money: bn(2003) }, order)).toBe(order);
    const later = { ...s, money: bn(2004) };
    const changed = quickInvestment(later, order);
    expect(changed.counts[1]).toBe(1);
    expect(changed.steps).toEqual(planInvestment(later, 50, 10).steps);
    expect(quickInvestment(s, changed)).not.toBe(changed);
    expect(quickInvestment({ ...s, drivers: 1, rungProgress: 10 }, order)).not.toBe(order);
    expect(quickInvestment(buyInvestment(s, order).state, order)).not.toBe(order);
    const small = quickInvestment(funded(99));
    expect(quickInvestment(funded(100), small).count).toBe(1);
  });
});

describe("组合试算", () => {
  it("separates insufficient budget from slow returns, including the exact cost boundary", () => {
    const game = funded(100);
    const small = planInvestment(game, 25, 10);
    expect(small.count).toBe(0);
    expect(small.nextCost?.toNumber()).toBe(50);
    expect(buyInvestment(game, small).state).toBe(game);
    const strict = planInvestment(game, 100, 5);
    expect(strict.count).toBe(0);
    expect(strict.nextCost).toBeNull();
    const order = planInvestment(game, 50, 10);
    expect(order.counts).toEqual([1, 0, 0, 0, 0]);
    expect(order.payback!.toNumber()).toBeCloseTo(50 / .15);
    expect(buyInvestment(game, order).state.money.eq(50)).toBe(true);
  });

  it("agrees with independent one-at-a-time purchases and re-evaluates adjacent tier boosts", () => {
    const start = { ...funded(1234567), gens: [8, 4, 1, 0, 0], rung: 2, rungProgress: 250 };
    const snapshot = toSave(start, 0);
    for (const share of BUDGET_SHARES) for (const minutes of PAYBACK_MINUTES) {
      const order = planInvestment(start, share, minutes);
      let game = start;
      let cost = bn(0);
      const moves: number[] = [];
      for (;;) {
        const available = MONEY_GENS.flatMap((_, tier) => {
          const q = quoteMoneyGen(game, tier, 1)!;
          if (cost.add(q.cost).gt(order.budget)) return [];
          const seconds = q.cost.div(previewMoneyGen(game, tier).increase).toNumber();
          return seconds > minutes * 60 ? [] : [{ tier, seconds }];
        });
        const next = available.sort((a, b) => a.seconds - b.seconds)[0];
        if (!next) break;
        const bought = buyMoneyGen(game, next.tier);
        game = bought.state;
        moves.push(next.tier);
        cost = cost.add(bought.spent!);
      }
      expect(order.steps).toEqual(moves);
      expect(order.cost.eq(cost)).toBe(true);
      expect(order.cost.lte(order.budget)).toBe(true);
      expect(order.payback!.lte(minutes * 60)).toBe(true);
      expect(order.after.eq(moneyRate(game))).toBe(true);
      const purchased = buyInvestment(start, order);
      expect(purchased.state.gens).toEqual(game.gens);
      expect(purchased.spent!.eq(cost)).toBe(true);
      expect(purchased.state.money.eq(game.money)).toBe(true);
    }
    expect(toSave(start, 0)).toEqual(snapshot);
  });

  it("never grows a displayed order, never deducts a stale order and rejects altered quotes", () => {
    const game = funded(10_000);
    const order = planInvestment(game, 50, 30);
    const later = funded(1e9);
    const bought = buyInvestment(later, order).state;
    expect(bought.gens).toEqual(order.gens);
    expect(bought.money.eq(later.money.sub(order.cost))).toBe(true);
    expect(buyInvestment(bought, order).state).toBe(bought);
    for (const stale of [funded(order.cost.toNumber()), { ...game, pendingAxiom: true }, buyMoneyGen(game, 1).state]) {
      expect(buyInvestment(stale, order).state).toBe(stale);
    }
    for (const bad of [{ ...order, cost: bn(0) }, { ...order, count: order.count + 1 },
      { ...order, steps: [-1] }, { ...order, counts: [999] }, { ...order, minutes: 1 as const }]) {
      expect(buyInvestment(game, bad).state).toBe(game);
    }
  });

  it("handles large balances and bounded prices in a later era", () => {
    const game: GameState = { ...funded("1e100"), phase: "era", era: 4, transcends: 4,
      axiom: "vl", alpha: eraAt(4).startAlpha, rung: 13 };
    const order = planInvestment(game, 10, 1);
    expect(order.counts.every(n => n > 500)).toBe(true);
    expect(order.payback!.lte(60)).toBe(true);
    const bought = buyInvestment(game, order);
    expect(bought.spent?.eq(order.cost)).toBe(true);
    expect(moneyRate(bought.state).eq(order.after)).toBe(true);
    expect(planInvestment({ ...game, gens: MONEY_GENS.map(() => 9999) }, 100, 30).count).toBe(0);
  });
});
