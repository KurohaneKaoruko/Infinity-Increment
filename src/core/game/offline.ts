import { bn, type BigNum } from "../bignum";
import { settleOffline, type OfflineReport } from "../save/offline";
import { PULSE_CAP_TICKS, TICK_MS } from "./config";
import { idleSpan, moneyRate, stepPosition } from "./engine";
import type { GameState } from "./state";

export interface GameOfflineReport extends OfflineReport {
  spent: BigNum;
  breakthroughs: number;
  eras: number;
}

/** Auto-deploy pays full prices from the running balance and carries the
 * current run policy across walls. Manual mode still waits for the player. */
export function catchUp(start: GameState, now: number) {
  let spent = bn(0);
  let breakthroughs = 0;
  const { state, report } = settleOffline(start, {
    lastSeen: start.lastSeen, now, moneyRate, batch: idleSpan,
    step(s) {
      const result = stepPosition(s);
      if (result.spent) spent = spent.add(result.spent);
      if (result.events.some(e => e.kind === "mutation" || e.kind === "transcended" || e.kind === "checkpoint")) {
        breakthroughs++;
      }
      return result.state;
    },
    isEqual(a, b) {
      if (a.pendingAxiom) return true;
      // With automation, even an idle machine can start once the wallet fills.
      if (a.autoDeploy) return false;
      return a.phase === "climb"
        ? a.rung === b.rung && a.rungProgress === b.rungProgress
        : a.era === b.era && a.alpha === b.alpha;
    },
    credit(s, income) {
      return { ...s, money: s.money.add(income) };
    },
  });
  const eras = state.era - start.era;
  const pulseTicks = Math.min(PULSE_CAP_TICKS, start.pulseTicks + Math.floor(report.seconds * 1000 / TICK_MS));
  return {
    state: { ...state, pulseTicks, lastSeen: Math.max(now, start.lastSeen) },
    report: { ...report, spent, breakthroughs, eras },
  };
}
