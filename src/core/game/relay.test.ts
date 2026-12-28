import { describe, expect, it } from "vitest";
import { decodeSave, encodeSave } from "../save/codec";
import { type GameState, fromSave, initialState, toSave } from "./state";
import { eraAt } from "./eras";
import { eraFrontier, isAdvancing, moneyRate, rungEta, rungRate, tick } from "./engine";
import { answerRelay, initialRelay, nextRelay, RELAY_CAP, sequenceQuestion } from "./relay";
import { catchUp } from "./offline";
import { TICKS_PER_SECOND } from "./config";

const start = (): GameState => ({ ...initialState(), rung: 2 });
function answer(s: GameState, correct = true) {
  const q = sequenceQuestion(s.relay.round);
  return answerRelay(s, q.options.findIndex(x => (x === q.solution) === correct));
}
const restore = (s: GameState) => fromSave(decodeSave(encodeSave(toSave(s, 0))));
function advance(s: GameState, ticks: number) {
  for (let i = 0; i < ticks; i++) s = tick(s).state;
  return s;
}
function eraStart(coefficient = 1): GameState {
  const def = eraAt(1);
  return { ...start(), phase: "era", era: 1, rung: 13, alpha: [def.gens[0]!.increment([], coefficient)],
    eraGens: def.gens.map((_, i) => i === 0 ? 1 : 0) };
}

describe("数列接力", () => {
  it("generates six unambiguous families with unique choices and a reproducible derivation", () => {
    const families = new Set<string>();
    for (let i = 0; i < 360; i++) {
      const q = sequenceQuestion(i);
      families.add(q.family);
      expect(sequenceQuestion(i)).toEqual(q);
      expect(q.values.length).toBe(5);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.solution);
      expect(q.options.every(x => Number.isInteger(x) && x > 0)).toBe(true);
      const [a, b, c, d, e] = q.values as [number, number, number, number, number];
      expect(q.solution).toBe([e + b - a, e * (b / a), e + (e - d) + (c - 2 * b + a),
        d + e, e + b - a, 2 * e + b - 2 * a][i % 6]);
      expect(q.explanation.endsWith(" = " + q.solution)).toBe(true);
    }
    expect(families.size).toBe(6);
  });

  it("accepts exactly one valid answer from the start, even through a reload", () => {
    const s = initialState();
    expect(nextRelay(s)).toBe(s);
    for (const i of [-1, 0.5, 4, NaN]) expect(answerRelay(s, i)).toBe(s);
    const win = restore(answer(s));
    expect(win.relay).toMatchObject({ round: 0, charge: 300, streak: 1, best: 1 });
    expect(answer(win)).toBe(win);
    const loss = restore(answer(nextRelay(win), false));
    expect(loss.relay).toMatchObject({ round: 1, charge: 300, streak: 0, best: 1 });
    expect(answer(loss)).toBe(loss);
    expect(s.relay).toEqual(initialRelay());
  });

  it("caps charge, keeps a best streak, and leaves the book and income unchanged", () => {
    const original = start();
    let s = original;
    for (let i = 0; i < 7; i++) s = nextRelay(answer(s));
    expect(s.relay).toMatchObject({ round: 7, charge: RELAY_CAP, streak: 7, best: 7 });
    expect(s.practice).toBe(original.practice);
    expect(moneyRate(s).eq(moneyRate(original))).toBe(true);
    expect(s.money.eq(original.money)).toBe(true);
    const data = toSave(s, 0);
    data.relay!.charge++;
    expect(() => decodeSave(encodeSave(data))).toThrow();
    delete data.relay;
    expect(fromSave(data).relay).toEqual(initialRelay());
  });

  it("charges only during motion, predicts expiry, and consumes the same ticks offline", () => {
    const paused = answer({ ...start(), autoDeploy: false });
    expect(isAdvancing(paused)).toBe(false);
    expect(rungEta(paused)).toBe(Infinity);
    expect(catchUp(paused, 10000).state.relay.charge).toBe(300);
    const active = { ...paused, drivers: 1 };
    expect(rungRate(active)).toBe(2);
    expect(rungEta(active)).toBe(2040);
    expect(rungEta({ ...active, rungProgress: 2030 })).toBe(20);
    const elapsed = advance(active, 31 * TICKS_PER_SECOND);
    expect(rungRate(elapsed)).toBe(1);
    expect(elapsed.rungProgress).toBe(61);
    const offline = catchUp(active, 31000).state;
    expect(offline.relay.charge).toBe(0);
    expect(offline.rungProgress).toBe(elapsed.rungProgress);
    expect(offline.money.toNumber()).toBeCloseTo(elapsed.money.toNumber() / 2);
    expect(active.relay.charge).toBe(300);
  });

  it("composes with permanent bonuses including fractional era carry and exact ETA", () => {
    const s = answer(eraStart(1001));
    s.practice.solved = [0, 1, 2];
    s.sequenceCarry = 37;
    s.relay.charge = 60;
    const eta = eraFrontier(s)!.eta;
    expect(eraFrontier(s)!.speed).toBeCloseTo(20.6);
    const before = advance(restore(s), Math.round(eta * TICKS_PER_SECOND) - 1);
    expect(eraFrontier(before)).toMatchObject({ index: 0, eta: 0.1 });
    expect(eraFrontier(tick(before).state)?.index).toBe(1);
  });

  it("pauses at a new unstaffed rung even when older generators still add terms", () => {
    const s = tick(answer({ ...eraStart(1199), autoDeploy: false })).state;
    expect(eraFrontier(s)?.index).toBe(1);
    expect(isAdvancing(s)).toBe(false);
    expect(advance(s, 50).relay.charge).toBe(299);
    expect(catchUp(s, 10000).state.relay.charge).toBe(299);
    const waiting = { ...answer(eraStart()), pendingAxiom: true };
    expect(advance(waiting, 10).relay.charge).toBe(300);
  });
});
