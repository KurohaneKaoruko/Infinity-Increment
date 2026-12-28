/* Save manager: main slot + one rolling backup slot; corrupted payloads
 * fall through to the backup instead of wiping player progress. */
import type { PlatformStorage } from "../platform/types";
import { migrate } from "./migrations";
import type { SaveData } from "./schema";

export class SaveManager {
  private invalidMain: string | null = null;
  private recovered = false;

  get loadedBackup(): boolean { return this.recovered; }

  constructor(
    private readonly storage: PlatformStorage,
    private readonly key = "infinity.save",
  ) {}

  /** Persist the current state, rotating the previous payload into the backup slot. */
  save(data: SaveData): void {
    const previous = this.storage.load(this.key);
    if (previous !== null && previous !== this.invalidMain) {
      this.storage.save(this.backupKey, previous);
    }
    this.storage.save(this.key, JSON.stringify(data));
    this.invalidMain = null;
  }

  /** Returns the newest readable save (main slot, then backup), or null. */
  load(): SaveData | null {
    this.recovered = false;
    this.invalidMain = null;
    for (const key of [this.key, this.backupKey]) {
      const raw = this.storage.load(key);
      if (raw === null) continue;
      try {
        const data = migrate(JSON.parse(raw));
        this.recovered = key === this.backupKey;
        return data;
      } catch {
        // Don't rotate corrupt data back over a working backup on autosave.
        if (key === this.key) this.invalidMain = raw;
      }
    }
    return null;
  }

  private get backupKey(): string {
    return `${this.key}.bak`;
  }
}
