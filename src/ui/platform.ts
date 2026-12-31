/* Web binding of PlatformStorage — the ONLY place that touches browser
 * storage. Everything in src/core stays platform-free. */
import type { PlatformStorage } from "../core/platform/types";
import { MemoryStorage } from "../core/platform/memory";
import { isToy } from "./target";

export class LocalStorage implements PlatformStorage {
  private readonly memory = new MemoryStorage();
  private temporary = false;

  constructor(
    private readonly onUnavailable?: () => void,
    private readonly prefix = isToy ? "infinity-increment.toy." : "",
  ) {}

  // Once access fails, keep this session isolated. Otherwise an older save on
  // disk could replace newer, unsaved progress or vice versa on the next tick.
  private useMemory(): void {
    this.temporary = true;
    this.onUnavailable?.();
  }

  load(key: string): string | null {
    if (this.temporary) return this.memory.load(key);
    try {
      const value = window.localStorage.getItem(this.prefix + key);
      if (value !== null) this.memory.save(key, value);
      return value;
    } catch {
      this.useMemory();
      return this.memory.load(key);
    }
  }

  save(key: string, value: string): void {
    this.memory.save(key, value);
    if (this.temporary) return;
    try {
      window.localStorage.setItem(this.prefix + key, value);
    } catch {
      this.useMemory();
    }
  }

  remove(key: string): void {
    this.memory.remove(key);
    if (this.temporary) return;
    try {
      window.localStorage.removeItem(this.prefix + key);
    } catch {
      this.useMemory();
    }
  }

  getItem(key: string): string | null { return this.load(key); }
  setItem(key: string, value: string): void { this.save(key, value); }
}
