import { describe, expect, it } from "vitest";
import { bn } from "../bignum";
import { encodeSave, decodeSave } from "../save/codec";
import { OFFLINE_CAP_MS, OFFLINE_MAX_TICKS } from "../save/offline";
import { eraAt } from "./eras";
import { moneyGenCost } from "./config";
import { fromSave, initialState, toSave, type GameState } from "./state";
import { PUZZLES } from "./puzzles";
import { CLIMB_LENGTH, driverCost, rungAt } from "./ops";
import { currentChapter, nextUnsolved, selectPuzzle, undoMove, unlockedCount } from "./practice";
import { catchUp } from "./offline";
import {
  absoluteApproach, buyEraGen, buyMoneyGen, climbValue, eraFrontier, eraGenCost, moneyRate, playMove, quoteEraDeployment,
  previewAxiom, previewMoneyGen, progressRank, quoteMoneyGen, rungRate, setAxiom, shopOffers, tick, toggleAutoDeploy,
} from "./engine";

function solve(s: GameState, index: number) {
  const start = selectPuzzle(s, index);
  return PUZZLES[index]!.solve([])!.reduce((v, move) => playMove(v, move).state, start);
}

function eraState(era: number, index = 0, coefficient = 1): GameState {
  const def = eraAt(era);
  return { ...initialState(), phase: "era", era, rung: CLIMB_LENGTH, transcends: era,
    eraGens: def.gens.map(() => 0), alpha: [def.gens[index]!.increment([], coefficient)] };
}

const roundTrip = (s: GameState) => fromSave(decodeSave(encodeSave(toSave(s, 1234))));

describe("推演进度和首通", () => {
  it("pays exactly once, including after undo, replay and a save round trip", () => {
    const start = { ...initialState(), drivers: 2, gens: [4], rungProgress: 120 };
    const solved = solve(start, 0);
    expect(start.practice.solved).toEqual([]);
    expect(solved.money.eq(moneyRate(start).mul(30))).toBe(true);
    expect(rungRate(solved)).toBeCloseTo(2.02);
    const replay = playMove(undoMove(solved), solved.practice.moves.at(-1)!);
    expect(replay.events).toEqual([]);
    expect(solve(roundTrip(replay.state), 0).money.eq(solved.money)).toBe(true);
    expect(nextUnsolved(solved)).toBe(1);
  });

  it("rejects unavailable moves and chapters, and can retrace a dead end", () => {
    const s = initialState();
    for (const idx of [-1, 0.2, 3, 99]) {
      expect(selectPuzzle(s, idx)).toBe(s);
      expect(playMove(s, idx).state).toBe(s);
    }
    const dead = playMove(playMove(s, 0).state, 0).state;
    expect(PUZZLES[0]!.solve(dead.practice.moves)).toBeNull();
    expect(PUZZLES[0]!.solve(undoMove(dead).practice.moves)).toHaveLength(2);
    expect(playMove(solve(s, 0), 0).events).toEqual([]);
  });

  it("preserves the latest winning route through undo, a new chapter and a portable save", () => {
    const first = solve(initialState(), 0);
    const replayed = [1, 1, 1].reduce((s, m) => playMove(s, m).state, selectPuzzle(first, 0));
    expect(first.practice.lastSolutions?.[0]).toEqual([0, 2, 2]);
    expect(replayed.practice.lastSolutions?.[0]).toEqual([1, 1, 1]);
    expect(replayed.money.eq(first.money)).toBe(true);
    const undone = roundTrip(undoMove(replayed));
    expect(undone.practice.moves).toEqual([1, 1]);
    expect(undone.practice.lastSolutions?.[0]).toEqual([1, 1, 1]);
    const after = tick({ ...solve(replayed, 1), rungProgress: 1799.99, drivers: 1 }).state;
    const book = roundTrip(after).practice;
    expect(book.selected).toBe(3);
    expect(book.lastSolutions).toEqual({ 0: [1, 1, 1], 1: PUZZLES[1]!.solve([]) });
    const copy = toSave(after, 123);
    copy.practice!.lastSolutions![0]!.pop();
    expect(after.practice.lastSolutions?.[0]).toEqual([1, 1, 1]);
  });

  it("recovers a legacy solution and discards corrupt, locked and unearned history", () => {
    const save = toSave(solve(initialState(), 0), 0);
    delete save.practice!.lastSolutions;
    const restored = fromSave(decodeSave(encodeSave(save)));
    expect(restored.practice.lastSolutions?.[0]).toEqual(save.practice!.moves);
    save.practice = { selected: 0, moves: [], solved: [0, 1, 3], lastSolutions: {
      0: [-1], 1: [0], 2: PUZZLES[2]!.solve([])!, 3: PUZZLES[3]!.solve([])!,
    } };
    const book = fromSave(decodeSave(encodeSave(save))).practice;
    expect(book.lastSolutions).toBeUndefined();
    expect(book.solved).toEqual([0, 1]);
    expect(book.moves).toEqual([]);
  });

  it("keeps unfinished work on a breakthrough and unlocks chapters by location", () => {
    const start = { ...initialState(), drivers: 1, rungProgress: rungAt(1).threshold };
    const progress = playMove(start, 1).state;
    const next = tick(progress).state;
    expect(unlockedCount(next)).toBe(6);
    expect(next.practice).toEqual(progress.practice);
    expect(tick(start).state.practice.selected).toBe(3);
    expect(currentChapter(eraState(1))).toBe(13);
    expect(unlockedCount(eraState(2))).toBe(45);
    expect(unlockedCount(eraState(1000))).toBe(PUZZLES.length);
  });

  it("round trips partial answers, flags and carry, defaults old saves to manual", () => {
    const s = { ...eraState(2), autoDeploy: false, sequenceCarry: 29, pendingAxiom: true };
    const game = playMove(selectPuzzle(solve(s, 0), 42), 0).state;
    const loaded = roundTrip(game);
    expect(loaded.practice).toEqual(game.practice);
    expect(loaded).toMatchObject({ sequenceCarry: 29, autoDeploy: false, pendingAxiom: true });
    expect(roundTrip({ ...s, autoDeploy: true })).toMatchObject({ autoDeploy: true, pendingAxiom: false });
    const data = toSave(game, 0);
    delete data.practice;
    delete data.autoDeploy;
    delete data.autoInvest;
    delete data.pulseTicks;
    delete data.pendingAxiom;
    delete data.sequenceCarry;
    expect(fromSave(decodeSave(encodeSave(data)))).toMatchObject({ autoDeploy: false,
      autoInvest: false, pendingAxiom: false, sequenceCarry: 0, practice: { selected: 42, solved: [], moves: [] } });
  });

  it("filters inaccessible and duplicate completions, ignores invalid replays", () => {
    const s = initialState();
    const data = toSave(s, 0);
    data.autoDeploy = true;
    data.practice = { selected: 0, moves: [67], solved: [1, 1, 3, 5, 999] };
    expect(fromSave(decodeSave(encodeSave(data)))).toMatchObject({ autoDeploy: true,
      practice: { selected: 0, solved: [1], moves: [] } });
    data.practice.moves = PUZZLES[0]!.solve([])!;
    expect(fromSave(data).practice.moves).toEqual([]);
    data.practice.moves = [-1];
    expect(() => decodeSave(encodeSave(data))).toThrow();
  });
});

describe("自动部署和纪元速度", () => {
  it("automates from the start and honors manual play independently of puzzles", () => {
    const start = { ...initialState(), money: bn(1000) };
    expect(tick(start).state.drivers).toBe(rungAt(1).maxDrivers);
    const manual = roundTrip(toggleAutoDeploy(start));
    expect(tick(manual).state.drivers).toBe(0);
    const two = solve(solve(manual, 0), 1);
    const three = solve(two, 2);
    expect(nextUnsolved(three)).toBeNull();
    expect(tick(three).state.drivers).toBe(0);
    const active = toggleAutoDeploy(three);
    const next = tick(active).state;
    expect(next.drivers).toBe(rungAt(1).maxDrivers);
    expect(next.rungProgress).toBeCloseTo(0.824);
    expect(tick(toggleAutoDeploy(active)).state.drivers).toBe(0);
  });

  it("starts only the current era generator and shows its true coefficient and ETA", () => {
    let s = { ...eraState(1, 18, 156), money: bn('1e60'), autoDeploy: true };
    expect(eraFrontier(s)).toMatchObject({ index: 18, perTick: 0, eta: Infinity });
    for (let i = 0; i < 10; i++) s = tick(s).state;
    expect(s.eraGens.reduce((sum, x) => sum + x, 0)).toBe(1);
    expect(eraFrontier(s)).toMatchObject({ index: 18, coefficient: 166, speed: 10, eta: 103.4 });
  });

  it("accrues fractional bonus ticks consistently over save and reload", () => {
    let s = solve(eraState(1, 0, 10), 0);
    s.eraGens[0] = 1;
    for (let i = 0; i < 100; i++) s = tick(i === 50 ? roundTrip(s) : s).state;
    expect(eraFrontier(s)).toMatchObject({ coefficient: 111, speed: 10.1 });
    expect(s.sequenceCarry).toBe(0);
    const edge = { ...s, sequenceCarry: 99, alpha: [eraAt(1).gens[0]!.increment([], 1198)] };
    expect(eraFrontier(edge)?.eta).toBe(0.1);
    expect(eraFrontier(tick(edge).state)?.index).toBe(1);
  });

  it("finds every active generator, including the entry below the first term", () => {
    for (const era of [1, 2, 3, 42]) {
      const def = eraAt(era);
      expect(eraFrontier({ ...eraState(era), alpha: def.startAlpha })?.index).toBe(0);
      for (let j = 0; j < def.gens.length; j++) {
        expect(eraFrontier(eraState(era, j, 2))).toMatchObject({ index: j, coefficient: 2 });
      }
    }
  });
});

describe("按目标用时部署", () => {
  it("quotes exactly the sum of individual purchases, deducting only the missing units", () => {
    const s = { ...eraState(1, 0, 40), money: bn("1e50") };
    s.eraGens[0] = 2;
    const plan = quoteEraDeployment(s, 10)!;
    expect(plan).toMatchObject({ count: 10, remaining: 1160, iterations: 100, eta: 9.7, affordable: true });
    const batch = buyEraGen(s, 0, 10);
    let singles: GameState = s;
    let spent = bn(0);
    for (let j = 0; j < 10; j++) {
      spent = spent.add(eraGenCost(singles, 0));
      singles = buyEraGen(singles, 0).state;
    }
    expect(plan.cost.eq(spent)).toBe(true);
    expect(batch.spent!.eq(spent)).toBe(true);
    expect(batch.state.eraGens).toEqual(singles.eraGens);
    expect(batch.state.money.eq(s.money.sub(spent))).toBe(true);
    expect(quoteEraDeployment(batch.state, 10)).toMatchObject({ count: 0, affordable: false });
    expect(buyEraGen(batch.state, 0, 10).state).toBe(batch.state);
    expect(s.eraGens[0]).toBe(2);
  });

  it("reaches each deadline with the minimum count under boosts, axioms and fractional work", () => {
    for (const era of [1, 2, 3, 16]) for (const axiom of [null, "vl", "forcing"]) {
      for (const seconds of [1, 10, 60] as const) {
        const s = { ...solve(eraState(era, 2, 50), 0), money: bn("1e150"), sequenceCarry: 96, axiom };
        s.relay.charge = 22;
        const plan = quoteEraDeployment(s, seconds)!;
        expect(plan.eta).toBeLessThanOrEqual(seconds);
        const next = buyEraGen(s, 2, seconds).state;
        expect(eraFrontier(next)!.eta).toBe(plan.eta);
        const fewer = { ...next, eraGens: [...next.eraGens] };
        fewer.eraGens[2] = plan.count - 1;
        expect(eraFrontier(fewer)!.eta).toBeGreaterThan(seconds);
        let cur = next;
        for (let j = 1; j < Math.round(plan.eta * 10); j++) cur = tick(cur).state;
        expect(eraFrontier(cur)!.index).toBe(2);
        expect(eraFrontier(tick(cur).state)!.index).toBe(3);
      }
    }
  });

  it("does not spend against a stale rung, a pending choice or an unaffordable plan", () => {
    const s = { ...eraState(1, 2, 1), money: bn("1e60") };
    expect(quoteEraDeployment(initialState(), 1)).toBeNull();
    expect(buyEraGen(s, 0, 60).state).toBe(s);
    expect(buyEraGen(s, 3, 10).state).toBe(s);
    const pending = { ...s, pendingAxiom: true };
    expect(buyEraGen(pending, 2, 10).state).toBe(pending);
    const poor = { ...s, money: bn(eraGenCost(s, 2)) };
    expect(buyEraGen(poor, 2, 1).state).toBe(poor);
    expect(buyEraGen(poor, 2).state.eraGens[2]).toBe(1);
    expect(tick({ ...s, autoDeploy: true }).state.eraGens[2]).toBe(1);
  });
});

describe("离线自动部署", () => {
  it("records the quoted prices when the wallet dwarfs a full deployment", () => {
    const s = { ...initialState(), money: bn("1e150"), rung: 2, autoDeploy: true };
    const costs = Array.from({ length: rungAt(2).maxDrivers }, (_, i) => driverCost(2, i));
    const { state, report } = catchUp(s, 1000);
    expect(state.drivers).toBe(costs.length);
    expect(report.spent.toNumber()).toBeCloseTo(costs.reduce((total, cost) => total + cost, 0));
    const era = { ...eraState(1), money: s.money, autoDeploy: true };
    expect(catchUp(era, 1000).report.spent.eq(eraGenCost(era, 0))).toBe(true);
  });

  it("earns a discounted income and pays the actual price before progressing", () => {
    const s = { ...initialState(), autoDeploy: true, rung: 2 };
    const idle = catchUp(s, 12000);
    expect(idle.state.drivers).toBe(0);
    expect(idle.state.money.toNumber()).toBeCloseTo(96);
    const { state, report } = catchUp(s, 15000);
    expect(state.drivers).toBe(1);
    expect(state.rungProgress).toBeGreaterThan(0);
    expect(report.spent.toNumber()).toBeCloseTo(driverCost(2, 0));
    expect(state.money.toNumber()).toBeCloseTo(report.moneyGain.sub(report.spent).toNumber());
    expect(s.money.toNumber()).toBe(0);
  });

  it("stays idle on manual play and still banks the full capped income", () => {
    const { state, report } = catchUp(toggleAutoDeploy(initialState()), OFFLINE_CAP_MS * 4);
    expect(report.ticksApplied).toBe(0);
    expect(state.money.toNumber()).toBeCloseTo(43200);
    expect(state.drivers).toBe(0);
  });

  it("rebuilds after an ordinary breakthrough and respects the simulation cap", () => {
    const s = { ...initialState(), money: bn('1e30'), rung: 2, autoDeploy: true,
      rungProgress: rungAt(2).threshold - 0.01 };
    const short = catchUp(s, 200);
    expect(short.state.rung).toBe(3);
    expect(short.state.drivers).toBe(rungAt(3).maxDrivers);
    expect(short.report.breakthroughs).toBe(1);
    expect(catchUp(s, OFFLINE_CAP_MS).report.ticksApplied).toBe(OFFLINE_MAX_TICKS);
  });

  it("waits for a manual choice at era walls only when auto-deploy is off", () => {
    const s = { ...eraState(1, eraAt(1).gens.length - 1, 1199), money: bn('1e65'), autoDeploy: false };
    s.eraGens[s.eraGens.length - 1] = 1;
    const automatic = catchUp(toggleAutoDeploy(s), 10000);
    expect(automatic.state.pendingAxiom).toBe(false);
    expect(automatic.state.eraGens[0]).toBe(1);
    expect(automatic.report.eras).toBe(1);
    const first = catchUp(s, 10000);
    expect(first.report.ticksApplied).toBe(1);
    expect(first.report.breakthroughs).toBe(1);
    const waiting = tick(roundTrip(first.state)).state;
    expect(waiting).toMatchObject({ era: 2, pendingAxiom: true, sequenceCarry: 0 });
    expect(waiting.eraGens[0]).toBe(0);
    expect(waiting.money.gte(eraGenCost(waiting, 0))).toBe(true);
    const next = tick(toggleAutoDeploy(setAxiom(waiting, 'forcing'))).state;
    expect(next.pendingAxiom).toBe(false);
    expect(next.eraGens[0]).toBe(1);
  });
});

describe("进度边界", () => {
  it("keeps income steady or rising across all authored terms and era walls with the same upgrades", () => {
    let prev = moneyRate(initialState());
    for (let era = 1; era <= 12; era++) {
      const def = eraAt(era);
      const first = moneyRate({ ...eraState(era), alpha: def.startAlpha });
      expect(first.gte(prev), def.name).toBe(true);
      prev = first;
      for (const [i, gen] of def.gens.entries()) {
        const income = moneyRate(eraState(era, i, def.threshold - 1));
        expect(income.gte(prev), gen.name).toBe(true);
        prev = income;
      }
    }
  });

  it("announces the destination and its waypoint as soon as the player arrives", () => {
    for (const era of [1, 2, 3]) {
      const def = eraAt(era);
      for (let i = 1; i < def.gens.length; i++) {
        const start = eraState(era, i - 1, def.threshold - 1);
        start.eraGens[i - 1] = 1;
        const { events } = tick(start);
        const destination = def.gens[i]!;
        expect(events[0]).toEqual({ kind: "checkpoint", to: destination.name });
        expect(events[1]).toEqual(destination.waypoint ? { kind: "waypoint", label: destination.waypoint } : undefined);
      }
    }
  });

  it("renders the 13th count after precisely 130 ticks and breaks at the exact threshold", () => {
    let s = { ...initialState(), drivers: 1, autoDeploy: false };
    for (let i = 0; i < 130; i++) s = tick(s).state;
    expect(climbValue(s)).toBe("13");
    s.rungProgress = 1799;
    for (let i = 0; i < 10; i++) s = tick(s).state;
    expect(s.rung).toBe(2);
    expect(s.rungProgress).toBe(0);
  });

  it("orders all era positions even when an ordinal head changes compaction", () => {
    let score = 0;
    let meter = 0;
    for (const era of [1, 2, 3, 4, 11, 12]) {
      const def = eraAt(era);
      for (const [idx] of def.gens.entries()) {
        for (const coef of [1, def.threshold - 1]) {
          const s = eraState(era, idx, coef);
          expect(progressRank(s)).toBeGreaterThan(score);
          expect(absoluteApproach(s)).toBeGreaterThan(meter);
          score = progressRank(s);
          meter = absoluteApproach(s);
        }
      }
    }
  });

  it("preserves an incomplete practice replay across an automatic breakthrough", () => {
    const s = { ...solve(initialState(), 0), rungProgress: 1799.99, drivers: 1 };
    const partial = undoMove(s);
    expect(tick(partial).state.practice).toEqual(partial.practice);
    expect(tick(s).state.practice.selected).toBe(3);
  });

  it("carries fractional tower bonuses without drift and never awards free idle progress", () => {
    const s = { ...solve(initialState(), 0), rung: 12, drivers: 1, autoDeploy: false };
    let next = s;
    for (let i = 0; i < 2000; i++) next = tick(next).state;
    expect(next.rungProgress).toBe(1.01);
    const waiting = solve({ ...eraState(1), autoDeploy: false }, 0);
    expect(tick(waiting).state.sequenceCarry).toBe(0);
  });
});

describe("批量购买", () => {
  it("compares full batch costs against actual boosted income without buying", () => {
    const game = { ...eraState(1), gens: [7, 13, 2, 8, 1], axiom: "forcing", money: bn("1e15") };
    const before = toSave(game, 0);
    for (const mode of [1, 10, "max"] as const) {
      const offers = shopOffers(game, mode);
      const times = offers.map((q, tier) => {
        const actual = buyMoneyGen(game, tier, mode);
        const increase = moneyRate(actual.state).sub(moneyRate(game));
        expect(q?.increase.eq(increase)).toBe(true);
        expect(q?.payback?.eq(actual.spent!.div(increase))).toBe(true);
        return q!.payback!.toNumber();
      });
      expect(offers.findIndex(q => q?.fastest)).toBe(times.indexOf(Math.min(...times)));
    }
    expect(toSave(game, 0)).toEqual(before);
    expect(shopOffers({ ...initialState(), money: bn(50) }, 1).some(q => q?.fastest)).toBe(false);
  });

  it("matches axiom forecasts with wall income, first deployment and actual time to convergence", () => {
    const base = solve(eraState(1), 0);
    const start = { ...base, money: bn(0), pendingAxiom: true, relay: { ...base.relay, charge: 230 } };
    expect(previewAxiom(initialState(), "vl")).toBeNull();
    expect(previewAxiom(start, "invalid")).toBeNull();
    for (const id of [null, "vl", "forcing"]) {
      const estimate = previewAxiom(start, id)!;
      const next = id ? setAxiom(start, id) : { ...start, pendingAxiom: false };
      expect(estimate.income.eq(moneyRate(next))).toBe(true);
      expect(estimate.wait).toBe(estimate.cost.div(estimate.income).toNumber());
      expect(estimate.threshold).toBe(eraFrontier(next)?.threshold);
      expect(previewAxiom({ ...start, money: estimate.cost }, id)?.wait).toBe(0);
      let game = buyEraGen({ ...next, money: estimate.cost }, 0).state;
      for (let i = 1; i < Math.round(estimate.eta * 10); i++) game = tick(game).state;
      expect(eraFrontier(game)?.index).toBe(0);
      expect(eraFrontier(tick(game).state)?.index).toBe(1);
    }
    expect(start.axiom).toBeNull();
    expect(start.pendingAxiom).toBe(true);
    expect(start.relay.charge).toBe(230);
  });

  it("matches ten separate rounded purchases, including the tier boost and the quote", () => {
    const s = { ...initialState(), money: bn(100000), gens: [2, 3, 0, 0, 0] };
    const batch = buyMoneyGen(s, 1, 10).state;
    const preview = previewMoneyGen(s, 1, 10);
    let individual: GameState = s;
    for (let i = 0; i < 10; i++) individual = buyMoneyGen(individual, 1).state;
    expect(batch.gens).toEqual(individual.gens);
    expect(batch.money.toNumber()).toBeCloseTo(individual.money.toNumber(), 6);
    expect(moneyRate(batch).eq(preview.afterPurchase)).toBe(true);
    expect(s.gens[1]).toBe(3);
    expect(s.money.eq(100000)).toBe(true);
  });

  it("maximizes purchases without over-drawing and rejects unaffordable exact batches", () => {
    const s = { ...initialState(), money: bn(108) };
    expect(buyMoneyGen(s, 0, 10).state).toBe(s);
    expect(quoteMoneyGen(s, 0, "max")?.count).toBe(2);
    const batch = buyMoneyGen(s, 0, "max").state;
    expect(batch.gens[0]).toBe(2);
    expect(batch.money.eq(0)).toBe(true);
    expect(buyMoneyGen(batch, 0, "max").state).toBe(batch);
    expect(buyMoneyGen(s, 99, "max").state).toBe(s);
  });

  it("allows a first era player to bootstrap income with one batch per tier", () => {
    let s: GameState = { ...eraState(1), money: bn('1e36') };
    for (let i = 4; i >= 0; i--) {
      s = buyMoneyGen(s, i, "max").state;
      expect(s.money.gte(0)).toBe(true);
      expect(s.money.lt(moneyGenCost(i, s.gens[i]!))).toBe(true);
    }
    expect(moneyRate(s).mul(5).gte(eraGenCost(s, 0))).toBe(true);
  });
});
