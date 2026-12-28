import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { bn } from "../core/bignum";
import { eraAt } from "../core/game/eras";
import { initialState, toSave, type GameState } from "../core/game/state";
import { encodeSave } from "../core/save/codec";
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
});
