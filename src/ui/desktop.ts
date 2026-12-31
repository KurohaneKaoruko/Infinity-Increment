import { createSignal } from "solid-js";
import { migrate } from "../core/save/migrations";
import type { SaveData } from "../core/save/schema";
import { isDesktop } from "./target";

type Slots = [string | null, string | null];
type Health = "unavailable" | "ready" | "writing" | "failed";
const [diskStatus, setDiskStatus] = createSignal<Health>("unavailable");
const [diskSavedAt, setDiskSavedAt] = createSignal<number | null>(null);
export { diskStatus, diskSavedAt };
export const diskProblem = () => diskStatus() === "unavailable" || diskStatus() === "failed";

function parse(raw: string | null): SaveData | null {
  if (raw === null) return null;
  try { return migrate(JSON.parse(raw)); } catch { return null; }
}

/** Both copies normally have identical timestamps. Prefer the file on a tie,
 * and use the backup only when its corresponding primary is unusable. */
export function chooseSave(local: SaveData | null, recovered: boolean, slots: Slots) {
  const main = parse(slots[0]);
  const file = main ?? parse(slots[1]);
  if (file && (!local || file.lastSeen >= local.lastSeen)) {
    return { data: file, backup: !main, fromFile: true };
  }
  return { data: local, backup: recovered, fromFile: false };
}

/** Serialize native writes. A burst of actions needs only its latest state
 * after the in-flight write has committed, even during a close request. */
export class DiskQueue {
  private pending: { payload: string; at: number } | null = null;
  private running: Promise<void> | null = null;

  constructor(
    private previous: string | null,
    private write: (payload: string, backup: string | null) => Promise<void>,
    private status: (health: Health) => void,
    private committed?: (time: number) => void,
  ) {}

  enqueue(data: SaveData): void {
    this.pending = { payload: JSON.stringify(data), at: data.lastSeen };
    this.status("writing");
    if (!this.running) this.running = this.drain();
  }

  async flush(): Promise<void> {
    while (this.running) await this.running;
  }

  private async drain(): Promise<void> {
    // Start on the next microtask, after the caller assigns this.running.
    await Promise.resolve();
    while (this.pending !== null) {
      const { payload, at } = this.pending;
      this.pending = null;
      try {
        await this.write(payload, this.previous);
        this.previous = payload;
        this.committed?.(at);
        if (!this.pending) this.status("ready");
      } catch {
        if (!this.pending) this.status("failed");
      }
    }
    this.running = null;
  }
}

let slots: Slots | null = null;
let queue: DiskQueue | null = null;

/** Never write to the native directory if it could not be read at startup. */
export async function readDesktop(): Promise<void> {
  if (!isDesktop) return;
  try {
    slots = await window.__TAURI__.core.invoke<Slots>("read_saves");
  } catch { setDiskStatus("unavailable"); }
}

export function restoreDesktop(local: SaveData | null, recovered: boolean) {
  if (!slots) return { data: local, backup: recovered, fromFile: false };
  const chosen = chooseSave(local, recovered, slots);
  const previous = chosen.data ? JSON.stringify(chosen.data) : null;
  queue = new DiskQueue(previous, (payload, backup) =>
    window.__TAURI__.core.invoke("write_save", { payload, backup }), setDiskStatus, setDiskSavedAt);
  if (chosen.fromFile && chosen.data) setDiskSavedAt(chosen.data.lastSeen);
  setDiskStatus("ready");
  return chosen;
}

export function mirrorSave(data: SaveData): void { queue?.enqueue(data); }
export async function flushDesktop(): Promise<void> { await queue?.flush(); }

export async function saveBeforeClose(
  save: () => void, safeToClose: () => boolean, offerBackup: (quit: () => void) => void, onError: () => void,
): Promise<void> {
  const win = window.__TAURI__.window.getCurrentWindow();
  let closing = false;
  const failed = () => { closing = false; onError(); };
  const quit = () => { closing = true; void win.destroy().catch(failed); };
  await win.onCloseRequested(event => {
    event.preventDefault();
    if (closing) return;
    closing = true;
    void (async () => {
      save();
      await flushDesktop();
      if (safeToClose()) quit();
      else {
        closing = false;
        offerBackup(quit);
      }
    })().catch(failed);
  });
}
