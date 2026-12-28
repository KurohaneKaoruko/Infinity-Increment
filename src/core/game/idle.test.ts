import { describe, expect, it } from "vitest";
import { bn } from "../bignum";
import { OFFLINE_CAP_MS, OFFLINE_EFFICIENCY, settleOffline } from "../save/offline";
import { PULSE_CAP_TICKS, TICK_MS } from "./config";
import { eraAt } from "./eras";
import { climbForecast, eraFrontier, eraGenCost, moneyRate, rungEta, stepPosition, tick } from "./engine";
import { catchUp } from "./offline";
import { CLIMB_RUNGS, ordinalRung } from "./ops";
import { initialState, type GameState } from "./state";

// Unbatched reference, including discounted income before the next purchase.
function slow(start: GameState, ms: number) {
  let spent = bn(0);
  const result = settleOffline(start, {
    lastSeen: start.lastSeen, now: start.lastSeen + ms, moneyRate,
    step(s) {
      const next = stepPosition(s);
      if (next.spent) spent = spent.add(next.spent);
      return next.state;
    },
    isEqual: () => false,
    credit: (s, income) => ({ ...s, money: s.money.add(income) }),
  });
  return { ...result, spent, state: { ...result.state,
    pulseTicks: Math.min(PULSE_CAP_TICKS, start.pulseTicks + Math.floor(ms / TICK_MS)) } };
}

function compareOffline(start: GameState, ms: number) {
  const { state, report } = catchUp(start, start.lastSeen + ms);
  const ref = slow(start, ms);
  expect({ ...state, money: 0, lastSeen: 0 }).toEqual({ ...ref.state, money: 0, lastSeen: 0 });
  expect(report.spent.eq(ref.spent)).toBe(true);
  expect(report.moneyGain.div(ref.report.moneyGain).toNumber()).toBeCloseTo(1, 8);
  expect(state.money.div(ref.state.money).toNumber()).toBeCloseTo(1, 8);
}

function entry(era: number, axiom: string | null = null): GameState {
  const def = eraAt(era);
  return { ...initialState(0, axiom), phase: "era", rung: 13, era, transcends: era,
    alpha: def.startAlpha, eraGens: def.gens.map(() => 0) };
}

describe("无人值守的增量循环", () => {
  it("starts, fills the first fleet and breaks through without a click or reward", () => {
    let game = initialState();
    for (let i = 0; i < 3000; i++) {
      if (i === 55) expect(game.drivers).toBe(0);
      if (i === 62) expect(game.drivers).toBe(1);
      if (i === 1200) expect(game.drivers).toBe(8);
      game = tick(game).state;
    }
    expect(game.rung).toBe(2);
    expect(game.drivers).toBeGreaterThan(0);
    expect(game.practice.solved).toEqual([]);
    expect(game.gens).toEqual(initialState().gens);
  });

  it("predicts a hands-off breakthrough and the first purchase for every rung", () => {
    for (const r of CLIMB_RUNGS) {
      const start = { ...initialState(), rung: r.n, alpha: ordinalRung(r.n, 0) };
      if (r.n > 1) {
        start.practice.solved = [0, 1, 2];
        start.relay.charge = 130;
        start.gens[0] = 8;
      }
      const plan = climbForecast(start);
      expect(plan.eta).toBeGreaterThan(plan.deployment);
      expect(plan.eta).toBeLessThan(1800);
      let s: GameState = start;
      let ticks = 0;
      let first = 0;
      while (s.phase === "climb" && s.rung === r.n && ticks < 18000) {
        const step = tick(s);
        ticks++;
        if (step.spent && !first) first = ticks;
        s = step.state;
      }
      expect(plan.deployment, r.id).toBe(first * TICK_MS / 1000);
      expect(plan.eta, r.id).toBe(ticks * TICK_MS / 1000);
      expect(start.money.eq(0)).toBe(true);
      expect(start.drivers).toBe(0);
    }
    const manual = { ...initialState(), autoDeploy: false, drivers: 2 };
    expect(climbForecast(manual)).toEqual({ eta: rungEta(manual), deployment: Infinity });
    expect(climbForecast({ ...manual, autoDeploy: true, rungProgress: 1799.9 })).toEqual({ eta: 0.1, deployment: Infinity });
  }, 30000);

  it("funds the first generator of every era without shopping", () => {
    for (const era of [1, 2, 3, 4, 12, 500]) {
      const start = entry(era);
      expect(moneyRate(start).mul(60).gte(eraGenCost(start, 0))).toBe(true);
      // Half-rate offline income can take twice the online time.
      const next = catchUp(start, 90000).state;
      expect(eraFrontier(next)?.speed).toBeGreaterThan(0);
    }
  });

  it("runs for the full day across era walls, independent of returning in hourly chunks", () => {
    const start = initialState();
    const { state, report } = catchUp(start, OFFLINE_CAP_MS);
    expect(report.ticksApplied * TICK_MS).toBe(OFFLINE_CAP_MS);
    expect(report.eras).toBeGreaterThan(10);
    expect(state.era).toBe(report.eras);
    expect(state.pendingAxiom).toBe(false);
    expect(state.practice.solved).toEqual([]);
    expect(state.gens).toEqual(start.gens);
    expect(state.money.gte(0)).toBe(true);
    expect(state.relay).toEqual(start.relay);
    let hourly = start;
    for (let hour = 1; hour <= 24; hour++) hourly = catchUp(hourly, hour * 3600000).state;
    expect({ ...state, money: 0 }).toEqual({ ...hourly, money: 0 });
    expect(hourly.money.div(state.money).toNumber()).toBeCloseTo(1, 8);
    expect(catchUp(start, OFFLINE_CAP_MS * 3).state).toEqual({ ...state, lastSeen: OFFLINE_CAP_MS * 3 });
  });

  it("agrees with every individual tick through purchases, boost expiry and all 13 transitions", () => {
    compareOffline(initialState(), 330057);
    for (const r of CLIMB_RUNGS) {
      const rungProgress = r.threshold - r.rate * 81.75;
      const s = { ...initialState(), rung: r.n, rungProgress, drivers: 2,
        alpha: ordinalRung(r.n, rungProgress), money: bn(r.baseCost * 2), gens: [5, 2, 0, 0, 0] };
      s.relay.charge = 85;
      s.practice.solved = [0, 1, 2];
      compareOffline(s, 57135);
    }
  });

  it("keeps the fractional carry, the active coefficient and lower terms identical", () => {
    for (const [era, index] of [[1, 0], [1, 15], [1, 25], [1, 33], [2, 9], [3, 0], [5, 7]] as const) {
      const def = eraAt(era);
      const s = entry(era, "forcing");
      if (index) s.alpha = [def.gens[index]!.increment([], 41)];
      s.eraGens = def.gens.map((_, i) => i < index ? 1 + i % 3 : 0);
      s.relay.charge = 450;
      s.practice.solved = [0, 1, 2, 4, 7, 9, 10];
      s.sequenceCarry = 53;
      compareOffline(s, 125063);
      s.autoDeploy = false;
      compareOffline(s, 37159);
    }
  }, 60000);

  it("matches discrete purchases across a rung, a checkpoint and an era wall", () => {
    const climb = catchUp({ ...initialState(), autoInvest: true }, 180000).state;
    const funded = { ...climb, money: bn(1800) };
    const breakthrough = catchUp(funded, 420000).state;
    expect(breakthrough.rung).toBeGreaterThan(funded.rung);
    expect(breakthrough.gens.some(Boolean)).toBe(true);
    compareOffline(funded, 240000);
    const start = { ...entry(2, "sprint"), autoInvest: true, money: bn(5e7) };
    const checkpoint = catchUp(start, 180000);
    expect(checkpoint.report.breakthroughs).toBeGreaterThan(0);
    expect(checkpoint.state.gens.some(Boolean)).toBe(true);
    compareOffline(start, 180037);
    const finalGen = eraAt(start.era).gens.at(-1)!;
    const wall = { ...start, alpha: [finalGen.increment([], 41)],
      eraGens: start.eraGens.map((_, i, all) => Number(i === all.length - 1)) };
    expect(catchUp(wall, 180000).state.era).toBeGreaterThan(wall.era);
    compareOffline(wall, 180037);
  });

  it("keeps the unattended route moving for a full day with auto-investment enabled", () => {
    const start = { ...initialState(), autoInvest: true };
    const { state, report } = catchUp(start, OFFLINE_CAP_MS);
    expect(report.ticksApplied * TICK_MS).toBe(OFFLINE_CAP_MS);
    expect(state.era).toBeGreaterThan(10);
    expect(state.pendingAxiom).toBe(false);
    expect(state.gens.every(n => n > 0)).toBe(true);
    expect(state.money.gte(0)).toBe(true);
    expect(state.practice.solved).toEqual([]);
  });

  it("retains the selected policy and discounts earnings even when a wall is crossed", () => {
    const start = entry(2, "vl");
    const { state, report } = catchUp(start, 7200000);
    expect(state.era).toBeGreaterThan(2);
    expect(state.policy).toBe("steady");
    expect(report.hitWall).toBe(false);
    const parked = { ...start, autoDeploy: false };
    expect(catchUp(parked, 60000).state.money.eq(moneyRate(parked).mul(60 * OFFLINE_EFFICIENCY))).toBe(true);
  });
});
