import { describe, expect, it, vi } from "vitest";
import { initialState, toSave } from "../core/game/state";
import { chooseSave, DiskQueue, saveBeforeClose } from "./desktop";

const sample = (t: number) => toSave(initialState(t), t);
const code = (t: number) => JSON.stringify(sample(t));

describe("desktop save mirror", () => {
  it("migrates an existing WebView save without setting the boot time forward", () => {
    expect(chooseSave(sample(12), false, [null, null])).toEqual({ data: sample(12), backup: false, fromFile: false });
    expect(chooseSave(null, false, [null, null]).data).toBeNull();
    const v0 = JSON.stringify({ alpha: 0, money: 7, gens: [], lastSeen: 42 });
    expect(chooseSave(null, false, [v0, null]).data).toMatchObject({ version: 3, money: "7", lastSeen: 42 });
  });

  it("prefers the newest usable copy and chooses disk on a tie", () => {
    expect(chooseSave(sample(20), false, [code(10), null]).fromFile).toBe(false);
    expect(chooseSave(sample(20), false, [code(20), null]).fromFile).toBe(true);
    expect(chooseSave(sample(10), false, [code(20), null]).data).toEqual(sample(20));
    expect(chooseSave(null, false, ["bad", code(7)])).toEqual({ data: sample(7), backup: true, fromFile: true });
    expect(chooseSave(sample(9), true, ["{}", ""])).toEqual({ data: sample(9), backup: true, fromFile: false });
  });

  it("serializes writes and coalesces bursts while closing", async () => {
    let release!: () => void;
    const busy = new Promise<void>(resolve => { release = resolve; });
    const write = vi.fn(async () => busy);
    const status = vi.fn();
    const queue = new DiskQueue(code(1), write, status);
    queue.enqueue(sample(2));
    await Promise.resolve();
    queue.enqueue(sample(3));
    queue.enqueue(sample(4));
    const finished = queue.flush();
    expect(write.mock.calls).toEqual([[code(2), code(1)]]);
    expect(status).toHaveBeenLastCalledWith("writing");
    release();
    await finished;
    expect(write.mock.calls).toEqual([[code(2), code(1)], [code(4), code(2)]]);
    expect(status).toHaveBeenLastCalledWith("ready");
  });

  it("keeps the last good backup when a write fails and permits retry", async () => {
    const write = vi.fn().mockRejectedValueOnce(new Error("disk full")).mockResolvedValue(undefined);
    const status = vi.fn();
    const committed = vi.fn();
    const queue = new DiskQueue(code(1), write, status, committed);
    queue.enqueue(sample(2));
    expect(status).toHaveBeenLastCalledWith("writing");
    await queue.flush();
    expect(status).toHaveBeenLastCalledWith("failed");
    expect(committed).not.toHaveBeenCalled();
    queue.enqueue(sample(3));
    await queue.flush();
    expect(write).toHaveBeenLastCalledWith(code(3), code(1));
    expect(committed).toHaveBeenCalledExactlyOnceWith(3);
    expect(status).toHaveBeenLastCalledWith("ready");
  });

  it("offers a backup before closing when both stores failed and retries on the next close", async () => {
    const destroy = vi.fn().mockResolvedValue(undefined);
    let close!: (event: { preventDefault(): void }) => void;
    const win = { destroy, onCloseRequested: async (fn: typeof close) => { close = fn; } };
    vi.stubGlobal("__TAURI__", { window: { getCurrentWindow: () => win } });
    try {
      const save = vi.fn(), offer = vi.fn(), fail = vi.fn(), event = { preventDefault: vi.fn() };
      const safe = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
      await saveBeforeClose(save, safe, offer, fail);
      close(event);
      close(event);
      await vi.waitFor(() => expect(offer).toHaveBeenCalledOnce());
      expect(save).toHaveBeenCalledOnce();
      expect(destroy).not.toHaveBeenCalled();
      close(event);
      await vi.waitFor(() => expect(destroy).toHaveBeenCalledOnce());
      expect(event.preventDefault).toHaveBeenCalledTimes(3);
      expect(save).toHaveBeenCalledTimes(2);
      expect(fail).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
