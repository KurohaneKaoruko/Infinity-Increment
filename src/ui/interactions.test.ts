import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { bn } from "../core/bignum";
import { eraAt } from "../core/game/eras";
import { initialState, toSave, type GameState } from "../core/game/state";
import { encodeSave } from "../core/save/codec";
import { formatOrd } from "../core/ordinal/format";
import App from "./App";
import { confirmImport, saveCode, state } from "./gamestore";

describe("compact play interactions", () => {
  let dispose: (() => void) | undefined;
  let host: HTMLDivElement;
  const nativeShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");

  function load(overrides: Partial<GameState> = {}): void {
    confirmImport(encodeSave(toSave({ ...initialState(Date.now()), ...overrides }, Date.now())));
    host = document.createElement("div");
    document.body.appendChild(host);
    dispose = render(() => App(), host);
  }

  function button(text: string): HTMLButtonElement {
    const found = [...host.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.includes(text));
    if (!found) throw new Error(`Missing button: ${text}`);
    return found;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline test"));
    localStorage.clear();
    // jsdom tracks the open attribute but does not implement native modality.
    if (!nativeShowModal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true, value(this: HTMLDialogElement) { this.open = true; },
    });
  });

  afterEach(() => {
    dispose?.();
    document.body.innerHTML = "";
    vi.clearAllTimers();
    vi.useRealTimers();
    if (!nativeShowModal) Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    vi.restoreAllMocks();
  });

  it("spends one shared pulse, persists it, and makes both unavailable", () => {
    load({ drivers: 4, money: bn(100), rungProgress: 100, pulseTicks: 450, autoInvest: true });
    button("小游戏").click();
    host.querySelector<HTMLDetailsElement>(".pulse-rewards")!.open = true;
    button("推进 +12 秒").click();
    expect(state().rungProgress).toBeCloseTo(148);
    expect(state().drivers).toBe(4);
    expect(state().money.eq(100)).toBe(true);
    expect(state().gens).toEqual(initialState().gens);
    expect(state().pulseTicks).toBe(0);
    expect(button("推进 +12 秒").disabled).toBe(true);
    expect(button("补给 +").disabled).toBe(true);
    expect(JSON.parse(localStorage.getItem("infinity.save")!).pulseTicks).toBe(0);
    expect(host.textContent).toContain("脉冲推进");
    vi.advanceTimersByTime(6500);
    expect(host.textContent).not.toContain("脉冲推进");
  });

  it("edits a real import code, clears the modal, and resets its settlement clock", () => {
    load();
    button("导入").click();
    expect(host.querySelector("dialog")?.open).toBe(true);
    const code = encodeSave(toSave({ ...initialState(), rung: 9, pulseTicks: 17 }, 0));
    const input = host.querySelector<HTMLTextAreaElement>("textarea")!;
    input.value = code;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(saveCode()).toBe(code);
    host.querySelector<HTMLButtonElement>("dialog button.primary")!.click();
    expect(state().rung).toBe(9);
    expect(state().pulseTicks).toBe(17);
    expect(state().lastSeen).toBe(Date.now());
    expect(host.querySelector("dialog")).toBeNull();
  });

  it("targets advanced progress rather than an old unowned node", () => {
    const era = eraAt(1);
    load({ phase: "era", era: 1, alpha: [era.gens[3]!.increment([], 1)],
      eraGens: era.gens.map(() => 0), money: bn("1e50"), autoDeploy: false });
    expect(host.querySelector(".era-stage .eyebrow")?.textContent).toContain(`04 / ${era.gens.length}`);
    host.querySelector<HTMLButtonElement>(".era-purchase")!.click();
    expect(state().eraGens[3]).toBe(1);
    expect(state().eraGens[0]).toBe(0);
    expect(host.querySelector(".device-count")?.textContent).toContain("×1");
    button("运行策略").click();
    expect(host.querySelector("dialog h2")?.textContent).toBe("运行策略");
    button("速推计划").click();
    expect(state().policy).toBe("sprint");
    button("运行策略").click();
    button("恢复默认策略").click();
    expect(state().policy).toBeNull();
  });

  it("keeps the same run and closes focus mode back to the previous tab", () => {
    load({ drivers: 2, rungProgress: 123 });
    button("商店").click();
    const start = state();
    host.querySelector<HTMLButtonElement>(".focus-toggle")!.click();
    expect(host.querySelector(".focus-panel h1")?.textContent).toBe("123");
    expect(host.querySelector(".focus-income")?.textContent).toContain("/s");
    expect(state()).toBe(start);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(host.querySelector(".tab.active")?.textContent).toContain("商店");
  });

  it("shows real coefficients across eras and returns a stalled run to the deployment controls", () => {
    const era = eraAt(1);
    load({ phase: "era", era: 1, alpha: [era.gens[2]!.increment([], 42)],
      eraGens: era.gens.map(() => 0), autoDeploy: false });
    button("商店").click();
    host.querySelector<HTMLButtonElement>(".focus-toggle")!.click();
    const reading = () => host.querySelector(".focus-panel h1")?.textContent;
    expect(reading()).toBe(formatOrd(state().alpha));
    const next = eraAt(2);
    confirmImport(encodeSave(toSave({ ...state(), era: 2, alpha: [next.gens[1]!.increment([], 17)],
      eraGens: next.gens.map(() => 0) }, Date.now())));
    expect(reading()).toBe(formatOrd(state().alpha));
    button("返回运算页").click();
    expect(host.querySelector(".era-purchase")).not.toBeNull();
    expect(host.querySelector(".focus-panel")).toBeNull();
  });

  it("saves settings locally and suppresses gameplay shortcuts while a modal is open", () => {
    load({ rung: 4, drivers: 5 });
    button("小游戏").click();
    button("设置").click();
    button("减少动态效果").click();
    button("放大文字").click();
    expect(localStorage.getItem("infinity.reduced")).toBe("1");
    expect(document.documentElement.classList.contains("large-text")).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "1" }));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "z" }));
    expect(state().practice.moves).toHaveLength(0);
    expect(host.querySelector(".focus-panel")).toBeNull();
    button("立即保存").click();
    expect(JSON.parse(localStorage.getItem("infinity.save")!).rung).toBe(4);
    host.querySelector<HTMLButtonElement>("[aria-label=关闭设置]")!.click();
    expect(host.querySelector("dialog")).toBeNull();
  });
});
