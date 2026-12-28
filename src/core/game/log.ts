/* Game events → readable terminal log lines (Chinese). */
import type { GameEvent } from "./engine";
import { SPEED_BONUS_PERCENT } from "./practice";

export function describeEvent(e: GameEvent): string | null {
  switch (e.kind) {
    case "mutation":
      return `第 ${e.rung} 级「${e.name}」突破，解锁 ${e.notation}。`;
    case "checkpoint":
      return `检查点 · ${e.to} 已解锁`;
    case "waypoint":
      return `抵达航点 ${e.label}`;
    case "transcended":
      return `越过 ${e.wall}，进入${e.name}。`;
    case "bought":
      return `已部署${e.what}`;
    case "solved":
      return `首次完成「${e.puzzle}」，主线推进速度永久 +${SPEED_BONUS_PERCENT}%。`;
    default:
      return null; // too frequent for the log
  }
}
