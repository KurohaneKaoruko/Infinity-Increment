import { afterEach, expect, it, vi } from "vitest";
import { catchUp } from "../core/game/offline";
import { tick } from "../core/game/engine";
import { toSave } from "../core/game/state";
import { bootGame, dismissOffline, offline, saveNow, state } from "./gamestore";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

it("settles delayed ticks, background tabs, cached pages and sleep exactly once", () => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const show = () => {
    hidden.mockReturnValue(false);
    window.dispatchEvent(new Event("pageshow"));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  };
  bootGame();
  // The next callback is late. Preserve its 50 ms remainder on the next one.
  vi.setSystemTime(Date.now() + 1550);
  vi.advanceTimersByTime(100);
  expect(state().money.toNumber()).toBeCloseTo(1.6);
  vi.setSystemTime(Date.now() + 50);
  vi.advanceTimersByTime(100);
  expect(state().money.toNumber()).toBeCloseTo(1.8);
  expect(offline()).toBeNull();

  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  const parked = state();
  const saved = localStorage.getItem("infinity.save");
  expect(saved).toBeTruthy();
  vi.advanceTimersByTime(16000);
  window.dispatchEvent(new Event("pagehide"));
  vi.advanceTimersByTime(284000);
  saveNow(); // The same callback runs on native close while minimized.
  expect(state()).toBe(parked);
  expect(localStorage.getItem("infinity.save")).toBe(saved);
  show();
  const returned = catchUp(parked, Date.now());
  expect(state()).toEqual(returned.state);
  expect(offline()).toEqual(returned.report);
  expect(offline()!.seconds).toBe(300);
  dismissOffline();
  vi.advanceTimersByTime(100);
  expect(state()).toEqual({ ...tick(returned.state).state, lastSeen: Date.now() });

  // A laptop lid closes with the page still visible. No visibility event.
  const awake = state();
  vi.setSystemTime(Date.now() + 3600000);
  vi.advanceTimersByTime(100);
  const restored = catchUp(awake, Date.now());
  show();
  expect(state()).toEqual(restored.state);
  expect(offline()).toEqual(restored.report);
  expect(JSON.parse(localStorage.getItem("infinity.save")!).lastSeen).toBe(Date.now());
  dismissOffline();

  // Page cache without a visibility event, followed by a backward clock jump.
  window.dispatchEvent(new Event("pagehide"));
  vi.setSystemTime(Date.now() + 60000);
  show();
  expect(state()).toEqual(catchUp(restored.state, Date.now()).state);
  expect(offline()!.seconds).toBe(60);
  dismissOffline();
  const before = state();
  vi.setSystemTime(Date.now() - 60000);
  vi.advanceTimersByTime(100);
  expect(state()).toBe(before);
  vi.advanceTimersByTime(100);
  expect(state()).toEqual({ ...tick(before).state, lastSeen: Date.now() });
  expect(offline()).toBeNull();

  // A more recent tab purchased a permanent upgrade and switched to manual.
  window.dispatchEvent(new Event("pagehide"));
  vi.advanceTimersByTime(300000);
  const updated = { ...state(), gens: [12, 0, 0, 0, 0], autoDeploy: false, lastSeen: Date.now() };
  localStorage.setItem("infinity.save", JSON.stringify(toSave(updated, Date.now())));
  vi.advanceTimersByTime(60000);
  show();
  expect(state()).toEqual(catchUp(updated, Date.now()).state);
  expect(offline()!.seconds).toBe(60);
  expect(JSON.parse(localStorage.getItem("infinity.save")!).gens).toEqual(updated.gens);
});
