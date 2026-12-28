/* Offline settlement: timestamp-delta catch-up with hard caps.
 * Generic over the game state so it never depends on game internals:
 * the caller supplies the per-tick step and the closed-form money rate. */
import { bn, type BigNum } from "../bignum";
import { TICK_MS } from "../game/config";

export const OFFLINE_CAP_MS = 24 * 60 * 60 * 1000; // 24h
export const OFFLINE_MAX_TICKS = OFFLINE_CAP_MS / TICK_MS;
export const OFFLINE_EFFICIENCY = 0.5;

export interface OfflineReport {
  /** settled wall-clock seconds (after capping) */
  seconds: number;
  /** Gross income, before any auto-deploy spending. */
  moneyGain: BigNum;
  ticksApplied: number;
  /** true when the step function stopped changing state (wall reached) */
  hitWall: boolean;
}

export interface OfflineOptions<S> {
  lastSeen: number;
  now: number;
  /** advance one discrete tick */
  step: (s: S) => S;
  /** Optional event-free span with the mean pre-tick income rate. */
  batch?: (s: S, limit: number, efficiency: number) => { state: S; ticks: number; rate: BigNum } | null;
  /** equality check to detect "nothing changes any more" (the wall) */
  isEqual: (a: S, b: S) => boolean;
  moneyRate: (s: S) => BigNum;
  /** If supplied, earnings from one step can fund the next purchase. */
  credit?: (s: S, income: BigNum) => S;
  capMs?: number;
  maxTicks?: number;
}

export function settleOffline<S>(
  state: S,
  opts: OfflineOptions<S>,
): { state: S; report: OfflineReport } {
  const capMs = opts.capMs ?? OFFLINE_CAP_MS;
  const maxTicks = opts.maxTicks ?? OFFLINE_MAX_TICKS;
  const dt = Math.max(0, Math.min(opts.now - opts.lastSeen, capMs));
  const seconds = dt / 1000;

  let current = state;
  let ticksApplied = 0;
  let hitWall = false;
  let moneyGain = bn(0);
  const totalTicks = Math.min(Math.floor(dt / TICK_MS), maxTicks);
  while (ticksApplied < totalTicks) {
    const batch = opts.batch?.(current, totalTicks - ticksApplied, OFFLINE_EFFICIENCY);
    const next = batch ? batch.state : opts.step(current);
    if (!batch && opts.isEqual(current, next)) {
      hitWall = true;
      break;
    }
    const ticks = batch?.ticks ?? 1;
    const income = (batch?.rate ?? opts.moneyRate(current)).mul(ticks * TICK_MS * OFFLINE_EFFICIENCY / 1000);
    moneyGain = moneyGain.add(income);
    current = opts.credit ? opts.credit(next, income) : next;
    ticksApplied += ticks;
  }

  // At rest, after the simulation cap, or for a partial tick, the rate is constant.
  const remaining = (dt - ticksApplied * TICK_MS) / 1000;
  const tail = opts.moneyRate(current).mul(remaining * OFFLINE_EFFICIENCY);
  moneyGain = moneyGain.add(tail);
  if (opts.credit) current = opts.credit(current, tail);
  return { state: current, report: { seconds, moneyGain, ticksApplied, hitWall } };
}

export function formatOfflineGain(moneyGain: BigNum): string {
  return moneyGain.toString();
}
