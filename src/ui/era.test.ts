import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "solid-js/web";
import { bn } from "../core/bignum";
import { eraAt } from "../core/game/eras";
import { rungThreshold } from "../core/game/ops";
import { initialState, toSave, type GameState } from "../core/game/state";
import { encodeSave } from "../core/save/codec";
import { confirmImport, state } from "./gamestore";
import OperationsPanel from "./OperationsPanel";

const noop = () => {};
const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
const preview = () => document.querySelector(".era-inspection")?.textContent;
const plan = (seconds: string) => Array.from(document.querySelectorAll<HTMLButtonElement>(".era-target button"))
  .find(el => el.textContent === seconds)!.click();

function restore(era: number, money = "1e80") {
  const def = eraAt(era);
  const s: GameState = { ...initialState(), autoDeploy: false, money: bn(money), era, phase: "era", alpha: def.startAlpha,
    transcends: era, eraGens: def.gens.map(() => 0), rung: 13 };
  confirmImport(encodeSave(toSave(s, 0)));
}

describe("纪元预览与部署", () => {
  let dispose: () => void;
  beforeEach(() => {
    restore(1, "1e50");
    const host = document.createElement("div");
    document.body.appendChild(host);
    dispose = render(() => OperationsPanel({ ladder: noop, shop: noop }), host);
  });
  afterEach(() => {
    dispose();
    document.body.innerHTML = "";
    localStorage.clear();
  });

  it("opens the first rung, navigates to the wall and previews a waypoint with no side effects", () => {
    const start = state();
    const first = button(".era-map button");
    first.click();
    expect(preview()).toContain("当前梯级");
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    expect(preview()).toContain(eraAt(1).wallName);
    expect(document.activeElement).toBe(button(".era-map button:last-child"));
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(preview()).toBeUndefined();
    button(".waypoint-link").click();
    expect(preview()).toContain("SVO");
    expect(state()).toBe(start);
  });

  it("uses local work for progress, including a carried argument and slow tower steps", () => {
    const progress = (rung: number, rungProgress: number) => {
      confirmImport(encodeSave(toSave({ ...initialState(), rung, rungProgress }, 0)));
      return document.querySelector(".meter .meter-stats")!.textContent;
    };
    const goal = rungThreshold(8);
    expect(progress(8, 0)).toContain("本级进度 0 /");
    expect(progress(8, goal / 2)).toContain("50.0%");
    expect(document.querySelector(".meter .meter-stats b")!.textContent).toBe(Math.floor(goal / 2).toLocaleString("en-US"));
    expect(progress(12, 0.125)).toContain("0.125 / 40");
    expect(progress(12, 39.999)).toContain("99.9%");
  });

  it("keeps one-click upgrades from delaying automatic deployment but respects manual mode", () => {
    confirmImport(encodeSave(toSave({ ...initialState(), rung: 2, money: bn(111) }, 0)));
    const upgrade = button(".upgrade-action");
    expect(upgrade.disabled).toBe(true);
    expect(upgrade.textContent).toContain("优先自动部署");
    upgrade.click();
    expect(state().money.toNumber()).toBe(111);
    button(".auto-switch").click();
    expect(upgrade.disabled).toBe(false);
    upgrade.click();
    expect(state().money.toNumber()).toBe(61);
    expect(state().gens[0]).toBe(1);
    expect(state().drivers).toBe(0);
  });

  it("charges a plan only on explicit purchase and only on the live rung", () => {
    const start = state();
    button(".era-map button:nth-child(27)").click();
    expect(preview()).toContain("LVO");
    plan("10 秒");
    const buy = button(".era-purchase");
    expect(buy.textContent).toContain("×12");
    expect(state()).toBe(start);
    buy.click();
    expect(state().eraGens[0]).toBe(12);
    expect(state().eraGens[26]).toBe(0);
    expect(state().money.lt(start.money)).toBe(true);
    expect(buy.disabled).toBe(true);
    expect(buy.textContent).toContain("已满足");
  });

  it("offers an affordable alternative, clears the preview on a new era and returns to the climb", () => {
    button(".waypoint-link").click();
    restore(3, "2e62");
    expect(preview()).toBeUndefined();
    expect(document.querySelectorAll(".era-map button")).toHaveLength(8);
    plan("1 秒");
    expect(button(".era-purchase").disabled).toBe(true);
    const before = state();
    button(".plan-alternative").click();
    expect(button(".era-purchase").disabled).toBe(false);
    expect(state()).toBe(before);
    expect(button(".era-target [aria-pressed=true]").textContent).toBe("单台");
    confirmImport(encodeSave(toSave(initialState(), 0)));
    expect(document.querySelector(".era-map")).toBeNull();
    expect(document.querySelector(".stage h1")?.textContent).toBe("加法");
  });
});
