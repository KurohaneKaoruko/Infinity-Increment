/* Reactive bridge between the pure core and Solid UI.
 * Owns: game loop (10tps), autosave, offline settlement, save-code dialog,
 * theme persistence and optional run policies.
 * Operations are all button-driven — no text commands. */
import { createSignal } from "solid-js";
import { initialState, fromSave, toSave, type GameState } from "../core/game/state";
import {
  absoluteApproach,
  approach,
  buyClickUpgrade,
  buyDriver,
  buyDriverMax,
  buyEraGen,
  buyMoneyGen,
  canBuyDriver,
  click,
  climbForecast,
  currentRung,
  driversLeft,
  eraFrontier,
  eraGenCost,
  eraOf,
  moneyBreakdown,
  moneyRate,
  playMove,
  nextDriverCost,
  omegaApproach,
  rungFraction,
  rungRate,
  rungReached,
  setAxiom,
  tick,
  toggleAutoDeploy,
  type BuyAmount,
  type EraTarget,
  type GameEvent,
} from "../core/game/engine";
import { pulseCharges, usePulse, type PulseMode } from "../core/game/pulse";
import { compactClimbValue } from "./gameview";
import { describeEvent } from "../core/game/log";
import { buyInvestment, type Investment } from "../core/game/investment";
import { selectPuzzle, undoMove, unlockedCount, SPEED_BONUS_PERCENT } from "../core/game/practice";
import { PUZZLES } from "../core/game/puzzles";
import { answerRelay, nextRelay, sequenceQuestion } from "../core/game/relay";
import { SaveManager } from "../core/save/manager";
import { encodeSave, decodeSave } from "../core/save/codec";
import { catchUp, type GameOfflineReport } from "../core/game/offline";
import { LocalStorage } from "./platform";
import { isDesktop, isWeb } from "./target";
import { diskProblem, diskSavedAt, mirrorSave, restoreDesktop, saveBeforeClose } from "./desktop";
import { focused, fullscreen, initDisplay, setSettings, settings } from "./display";
import {
  deviceId,
  fetchBoard,
  probeServer,
  readName,
  scoreOf,
  sanitizeName,
  submitScore,
  type LeaderboardBoard,
} from "./leaderboard";
import { formatMoney, formatSeconds } from "./format";
import { PULSE_MONEY_SECONDS, PULSE_PROGRESS_SECONDS, TICK_MS, TICKS_PER_SECOND } from "../core/game/config";
import { formatOrd } from "../core/ordinal/format";

const [state, setState] = createSignal<GameState>(initialState(Date.now()));
const [memoryOnly, setMemoryOnly] = createSignal(false);
const temporarySession = () => memoryOnly() && (!isDesktop || diskProblem());
const storage = new LocalStorage(() => setMemoryOnly(true));
// A preference write can fail before the main save has even been read.
const preferences = new LocalStorage();
const [notice, showNotice] = createSignal<string | null>(null);
let noticeTimer: number | undefined;
function setNotice(message: string): void {
  showNotice(message);
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => showNotice(null), 6000);
}
const [offline, setOffline] = createSignal<GameOfflineReport | null>(null);
const [axiomSettings, setAxiomSettings] = createSignal(false);
const axiomPrompt = () => (state().pendingAxiom || axiomSettings()) && !saveDialog() && !settings();
export const speedBonus = () => state().practice.solved.length * SPEED_BONUS_PERCENT;
const [saveDialog, setSaveDialog] = createSignal<"export" | "import" | null>(null);
const [saveCode, setSaveCode] = createSignal("");
const [saveFeedback, setSaveFeedback] = createSignal("");
const [quitUnsaved, setQuitUnsaved] = createSignal<(() => void) | null>(null);
export { quitUnsaved };
const [theme, setTheme] = createSignal<"dark" | "light">(
  preferences.load("infinity.theme") === "light" ? "light" : "dark",
);

/* leaderboard — only meaningful on server deployments. probeServer() 404s on
 * static hosts, so the panel stays hidden there. */
export type LbStatus = "hidden" | "loading" | "ready" | "error";
const [lbStatus, setLbStatus] = createSignal<LbStatus>("hidden");
const [lbBoard, setLbBoard] = createSignal<LeaderboardBoard>({ entries: [], total: 0, generatedAt: 0 });
const [lbBusy, setLbBusy] = createSignal(false);
const [lbName, setLbName] = createSignal<string>("");

export { state, notice, offline, axiomPrompt, saveDialog, saveCode, saveFeedback, theme, temporarySession };
export { lbStatus, lbBoard, lbBusy, lbName };

/** the current era definition */
export const era = () => eraOf(state());
/** 0 → 1 across whatever ladder the player is standing on */
export const progress = () => approach(state());
/** 逼近 ω 的进度(阶梯走完就是 1) */
export const omegaMeter = () => omegaApproach(state());
/** 逼近绝对无穷 Ω(永不到达) */
export const absoluteMeter = () => absoluteApproach(state());

/* ---------------- the climb ---------------- */

export const climbing = () => state().phase === "climb";
/** the rung the player is standing on */
export const rung = () => currentRung(state());
/** the position written in the notation the climb has reached */
export const climbText = () => compactClimbValue(state());
/** how full the current rung is (0 → 1) */
export const rungFill = () => rungFraction(state());
/** progress per second at the current rung */
export const climbSpeed = () => rungRate(state());
export const relaySeconds = () => Math.ceil(state().relay.charge / TICKS_PER_SECOND);
/** machines deployed / the rung's limit */
export const machines = () => state().drivers;
export const machineRoom = () => driversLeft(state());
/** price of the next machine */
export const machineCost = () => nextDriverCost(state());
export const machineAffordable = () => canBuyDriver(state());
/** 算力构成的逐项拆解。 */
export const incomeParts = () => moneyBreakdown(state());

let manager: SaveManager | null = null;
const [localSavedAt, setLocalSavedAt] = createSignal<number | null>(null);
export const savedAt = () => isDesktop && memoryOnly() ? diskSavedAt() : localSavedAt();
let booted = false;

function mgr(): SaveManager {
  if (!manager) manager = new SaveManager(storage);
  return manager;
}

function noticeEvent(events: GameEvent[]): void {
  const lines = events
    .filter((e) => e.kind !== "clicked" && e.kind !== "bought" && e.kind !== "solved")
    .map(describeEvent)
    .filter((l): l is string => l !== null);
  if (lines.length > 0) setNotice(lines[lines.length - 1]!);
  if (events.some((e) => e.kind === "transcended" || e.kind === "mutation" || e.kind === "solved")) saveGame();
}

function applyTheme(t: "dark" | "light"): void {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0b1013" : "#eeefea");
}

export function toggleTheme(): void {
  const t = theme() === "dark" ? "light" : "dark";
  setTheme(t);
  preferences.save("infinity.theme", t);
  applyTheme(t);
}

function advance(next: GameState): void {
  setState({ ...next, lastSeen: Date.now() });
}

function saveGame(now = Date.now()): void {
  const s = state();
  const data = toSave(s, Math.max(now, s.lastSeen));
  mgr().save(data);
  if (isDesktop) mirrorSave(data);
  if (!memoryOnly()) setLocalSavedAt(now);
}

// A minimized window has already been saved by suspend(). Do not stamp a
// later time on that same balance when the user quits from the taskbar.
export function saveNow(): void { saveCurrent(); }
let saveCurrent = () => saveGame();

function resumeGame(s: GameState, now = Date.now()): void {
  const result = catchUp(s, now);
  setState(result.state);
  if (result.report.seconds >= 60 || result.report.breakthroughs > 0) {
    setOffline(result.report);
  }
  if (result.report.seconds >= 1) saveGame();
}

function runTicks(count: number): void {
  if (!count) return;
  let s = state();
  const events: GameEvent[] = [];
  for (let i = 0; i < count; i++) {
    const step = tick(s);
    s = step.state;
    events.push(...step.events);
  }
  advance(s);
  if (events.length > 0) noticeEvent(events);
}

/** Only the development server exposes a clock for deterministic play tests. */
let manualClock = false;
let manualCarry = 0;
let rebaseClock = (_now: number) => {};

function installPlayTools(): void {
  Object.assign(window, {
    advanceTime(ms: number) {
      if (!Number.isFinite(ms) || ms < 0) return;
      manualClock = true;
      manualCarry += Math.min(ms, 3_600_000);
      const count = Math.floor((manualCarry + 1e-8) / TICK_MS);
      manualCarry -= count * TICK_MS;
      runTicks(count);
    },
    render_game_to_text() {
      const s = state();
      const { selected, moves, solved } = s.practice;
      const puzzle = PUZZLES[selected]!;
      const view = puzzle.view(moves)!;
      const frontier = eraFrontier(s);
      const q = sequenceQuestion(s.relay.round);
      const surface = document.querySelector(".modal") ?? document;
      return JSON.stringify({
        page: focused() ? "专注挂机" : document.querySelector(".tab.active")?.textContent,
        modal: settings() ? "settings" : axiomPrompt() ? "axiom" : saveDialog(),
        offline: offline() && offlineSummary(offline()!),
        phase: s.phase, era: s.era, rung: s.rung, value: climbing() ? climbText() : formatOrd(s.alpha),
        money: s.money.toString(), perSecond: moneyRate(s).toString(), click: s.clickLevel,
        temporarySession: temporarySession(), theme: theme(), fullscreen: fullscreen(), focused: focused(),
        preview: document.querySelector(".rung-preview output")?.textContent,
        eraPreview: document.querySelector(".era-inspection")?.textContent,
        axiomPreview: Array.from(document.querySelectorAll(".axiom-card"), el => el.textContent),
        investment: document.querySelector("#investment-plan") ? {
          settings: Array.from(document.querySelectorAll<HTMLSelectElement>(".investment-controls select"), el => el.value),
          counts: Array.from(document.querySelectorAll(".investment-row b"), el => Number(el.textContent?.slice(1))),
          summary: document.querySelector(".investment-summary")?.textContent,
          status: document.querySelector("#investment-plan .plan-status")?.textContent,
        } : undefined,
        codex: document.querySelector(".codex-text h2")?.textContent,
        lab: document.querySelector(".ordinal-lab") ? {
          results: Array.from(document.querySelectorAll(".lab-results output"), el => el.textContent),
          explanation: document.querySelector(".ordinal-lab p")?.textContent,
        } : undefined,
        progress: progress(), gens: s.gens, eraGens: s.eraGens, axiom: s.axiom,
        autoDeploy: s.autoDeploy, autoInvest: s.autoInvest, autoUnlocked: true, speedBonus: speedBonus(),
        pulse: { ticks: s.pulseTicks, charges: pulseCharges(s) },
        relay: { ...s.relay, active: !!document.querySelector(".relay-panel"), seconds: relaySeconds(),
          family: q.family, values: q.values, options: q.options, clue: q.clue,
          solution: s.relay.answer === null ? undefined : q.solution },
        practice: { selected, title: puzzle.title, target: puzzle.target, limit: puzzle.limit,
          trail: view.trail, moves, complete: view.solved, solved, unlocked: unlockedCount(s),
          review: document.querySelector("#review-body ol") ?
            Array.from(document.querySelectorAll("#review-body li"), node => node.textContent) : undefined,
          operations: puzzle.labels, available: view.available },
        frontier: frontier && { index: frontier.index, term: formatOrd([frontier.term]),
          value: frontier.coefficient, target: frontier.threshold, speed: frontier.speed, eta: frontier.eta,
          plan: document.querySelector(".era-target [aria-pressed=true]")?.textContent,
          quote: document.querySelector(".era-purchase")?.textContent,
          preview: document.querySelector(".era-plan-note")?.textContent },
        machines: climbing() ? { count: s.drivers, max: rung().maxDrivers, cost: machineCost(),
          progress: s.rungProgress, target: rung().threshold, speed: climbSpeed(), ...climbForecast(s) } : undefined,
        controls: Array.from(surface.querySelectorAll<HTMLButtonElement>("button:enabled"), (b) =>
          b.getAttribute("aria-label") || b.textContent?.trim()),
      });
    },
  });
}

/** Timers can drift or stop entirely while a computer sleeps. Use elapsed
 * time, preserving sub-tick remainders. A gap as long as an autosave period
 * follows the same bounded settlement path as closing and reopening the tab. */
function startGameClock(): void {
  const savePeriod = 15_000;
  let lastTick = state().lastSeen;
  let hiddenAt: number | null = document.hidden ? lastTick : null;
  rebaseClock = now => {
    lastTick = now;
    if (hiddenAt !== null) hiddenAt = now;
    manualCarry = 0;
  };
  const update = (now = Date.now()) => {
    if (manualClock || hiddenAt !== null) return;
    const elapsed = now - lastTick;
    if (elapsed < 0) {
      lastTick = now;
    } else if (elapsed >= savePeriod) {
      const lastSeen = lastTick;
      lastTick = now;
      resumeGame({ ...state(), lastSeen }, now);
    } else {
      const count = Math.floor(elapsed / TICK_MS);
      lastTick += count * TICK_MS;
      runTicks(count);
    }
  };
  const suspend = () => {
    if (hiddenAt !== null) return;
    const now = Date.now();
    update(now);
    hiddenAt = now;
    saveGame(now);
  };
  const resume = () => {
    if (document.hidden) return;
    if (hiddenAt === null) return update();
    const lastSeen = hiddenAt;
    hiddenAt = null;
    lastTick = Date.now();
    if (manualClock) return;
    // A second tab may have continued this save while the first was hidden.
    // Never settle the same absence again from the older in-memory balance.
    const latest = mgr().load();
    if (latest && latest.lastSeen > lastSeen && latest.lastSeen <= lastTick) {
      setOffline(null);
      setAxiomSettings(false);
      resumeGame(restoreLocalSave(latest), lastTick);
      setNotice("已接续其他页面保存的进度。");
    } else {
      resumeGame({ ...state(), lastSeen }, lastTick);
    }
  };
  setInterval(update, TICK_MS);
  saveCurrent = () => {
    if (hiddenAt !== null) return;
    update();
    saveGame();
  };
  setInterval(saveCurrent, savePeriod);
  window.addEventListener("pagehide", suspend);
  window.addEventListener("pageshow", resume);
  window.addEventListener("focus", resume);
  document.addEventListener("visibilitychange", () => document.hidden ? suspend() : resume());
}

function restoreLocalSave(data: ReturnType<typeof toSave>): GameState {
  const pref = preferences.load("infinity.autopilot");
  return fromSave(data, pref === "0" ? false : pref === "1" ? true : undefined);
}

export function bootGame(): void {
  if (booted) return;
  booted = true;
  applyTheme(theme());

  const local = mgr().load();
  const loaded = isDesktop ? restoreDesktop(local, mgr().loadedBackup)
    : { data: local, backup: mgr().loadedBackup };
  if (loaded.data) {
    setLocalSavedAt(loaded.data.lastSeen);
    resumeGame(restoreLocalSave(loaded.data));
    if (isDesktop) saveGame();
    if (loaded.backup) setNotice("主存档不可用，已恢复上一次备份。");
  } else {
    setState(initialState(Date.now()));
    saveGame(); // Persist the first few seconds even when the host discards the tab.
  }

  if (import.meta.env.DEV && !import.meta.env.TEST) installPlayTools();
  startGameClock();
  initDisplay(setNotice);
  if (isDesktop) void saveBeforeClose(saveNow, () => !temporarySession(), quit => {
    setSettings(false);
    openSaveDialog("export");
    setQuitUnsaved(() => quit);
  }, () => setNotice("关闭窗口失败，请重新尝试。")).catch(() =>
    setNotice("退出前请在设置里手动保存。"));
  if (isWeb) void probeLeaderboard();
}

/* ------------------------------------------------------------------ */
/* leaderboard (server deployments)                                    */
/* ------------------------------------------------------------------ */

async function probeLeaderboard(): Promise<void> {
  setLbStatus("loading");
  if (!(await probeServer())) {
    setLbStatus("hidden"); // static deployment: feature absent, UI hides
    return;
  }
  setLbName(readName(preferences));
  setLbStatus("ready");
  await refreshBoard();
}

export async function refreshBoard(): Promise<void> {
  if (lbStatus() === "hidden") return;
  try {
    setLbBoard(await fetchBoard(20));
    setLbStatus("ready");
  } catch {
    setLbStatus("error");
  }
}

export function renamePlayer(raw: string): void {
  const n = sanitizeName(raw);
  setLbName(n);
  preferences.save("infinity.lb.name", n);
}

export async function submitToLeaderboard(): Promise<void> {
  const s = lbStatus();
  if (s === "hidden" || s === "loading" || lbBusy()) return;
  setLbBusy(true);
  try {
    const sub = scoreOf(state(), lbName(), deviceId(preferences));
    const board = await submitScore(sub);
    setLbBoard(board);
    setLbStatus("ready");
    const mine = board.entries.find((e) => e.self);
    setNotice(
      board.improved && mine
        ? `个人最佳已上传,当前第 ${board.entries.indexOf(mine) + 1} 名。`
        : board.improved
          ? "已上榜(首条记录)。"
          : "已提交,但未超过你的历史最佳。",
    );
  } catch {
    setLbStatus("error");
    setNotice("排行榜提交失败:网络异常或服务器不可达。");
  } finally {
    setLbBusy(false);
  }
}

/* ------------------------------------------------------------------ */
/* Player actions                                                      */
/* ------------------------------------------------------------------ */

export function clickAction(): void {
  const r = click(state());
  advance(r.state);
  noticeEvent(r.events);
}

export function buyGen(tier: number, amount: BuyAmount): void {
  const r = buyMoneyGen(state(), tier, amount);
  if (r.events.length > 0) {
    advance(r.state);
    noticeEvent(r.events);
  }
}

export function confirmInvestment(order: Investment): boolean {
  const result = buyInvestment(state(), order);
  if (!result.spent) return false;
  advance(result.state);
  saveGame();
  return true;
}

/** deploy one machine on the current rung */
export function buyMachine(): void {
  const r = buyDriver(state());
  if (r.events.length > 0) {
    advance(r.state);
    noticeEvent(r.events);
  }
}

/** deploy as many machines as the money allows */
export function buyMachineMax(): void {
  const r = buyDriverMax(state());
  if (r.events.length > 0) {
    advance(r.state);
    noticeEvent(r.events);
  }
}

/** Buy one unit or the quoted batch on the current era's rung. */
export function buyEra(idx: number, target: EraTarget = 0): void {
  const r = buyEraGen(state(), idx, target);
  if (r.events.length > 0) {
    advance(r.state);
    noticeEvent(r.events);
  }
}

export function buyClick(): void {
  const r = buyClickUpgrade(state());
  if (r.events.length > 0) {
    advance(r.state);
    noticeEvent(r.events);
  }
}

/** is rung idx purchasable right now? (reached + affordable) */
export function eraRungStatus(
  idx: number,
): { locked: boolean; owned: number; cost: number; affordable: boolean } {
  const s = state();
  const owned = s.eraGens[idx] ?? 0;
  const cost = eraGenCost(s, idx);
  return {
    locked: !rungReached(s, idx),
    owned,
    cost,
    affordable: Number.isFinite(cost) && s.money.gte(cost),
  };
}

export function choosePuzzle(index: number): void {
  advance(selectPuzzle(state(), index));
  saveGame();
}

export function makeMove(move: number): string | undefined {
  const r = playMove(state(), move);
  if (r.state === state()) return;
  advance(r.state);
  noticeEvent(r.events);
  if (!r.events.length) saveGame();
  const event = r.events[0];
  return event?.kind === "solved" ? formatMoney(event.gain) : undefined;
}

export function undoPuzzle(): void {
  advance(undoMove(state()));
  saveGame();
}

export function playRelay(index: number): number | undefined {
  const next = answerRelay(state(), index);
  if (next === state()) return;
  const seconds = (next.relay.charge - state().relay.charge) / TICKS_PER_SECOND;
  advance(next);
  saveGame();
  return seconds;
}

export function continueRelay(): void {
  const next = nextRelay(state());
  if (next === state()) return;
  advance(next);
  saveGame();
}

export function toggleAutomation(): void {
  advance(toggleAutoDeploy(state()));
  saveGame();
}

export function toggleAutoInvestment(): void {
  advance({ ...state(), autoInvest: !state().autoInvest });
  saveGame();
}

export function pulseAction(mode: PulseMode): void {
  const before = state();
  const result = usePulse(before, mode);
  if (result.state === before) return;
  advance(result.state);
  if (result.events.length) noticeEvent(result.events);
  else setNotice(mode === "progress"
    ? "脉冲推进 · " + PULSE_PROGRESS_SECONDS + " 秒"
    : "脉冲补给 +" + formatMoney(moneyRate(before).mul(PULSE_MONEY_SECONDS)) + " 算力");
  saveGame();
}

export function openAxiomSettings(): void {
  if (state().phase === "era") setAxiomSettings(true);
}

export function chooseAxiom(id: string | null): void {
  advance(setAxiom(state(), id));
  setAxiomSettings(false);
  saveGame();
}

export function dismissAxiomPrompt(): void {
  setAxiomSettings(false);
  if (!state().pendingAxiom) return;
  advance({ ...state(), pendingAxiom: false });
  saveGame();
}

export function dismissOffline(): void {
  setOffline(null);
}

/* ------------------------------------------------------------------ */
/* Save-code dialog (replaces import/export commands)                  */
/* ------------------------------------------------------------------ */

export function openSaveDialog(mode: "export" | "import"): void {
  setSaveFeedback("");
  setSaveCode(mode === "export" ? encodeSave(toSave(state(), Date.now())) : "");
  setSaveDialog(mode);
}

export function editSaveCode(code: string): void {
  if (saveDialog() !== "import") return;
  setSaveCode(code);
  setSaveFeedback("");
}

export function closeSaveDialog(): void {
  setSaveDialog(null);
  setQuitUnsaved(null);
  setSaveCode("");
}

export function confirmImport(code: string): void {
  try {
    const data = decodeSave(code);
    const now = Date.now();
    const restored = { ...fromSave(data), lastSeen: now };
    rebaseClock(now);
    setState(restored);
    setOffline(null);
    setAxiomSettings(false);
    saveGame();
    setNotice("存档已恢复。");
    closeSaveDialog();
  } catch {
    setSaveFeedback("存档码无效，当前进度未改变。");
  }
}

export async function copySaveCode(): Promise<void> {
  try {
    await navigator.clipboard.writeText(saveCode());
    setSaveFeedback("存档码已复制到剪贴板。");
  } catch {
    document.querySelector<HTMLTextAreaElement>(".code-area")?.select();
    setSaveFeedback("浏览器无法自动复制，请手动复制选中的存档码。");
  }
}

export function offlineSummary(r: GameOfflineReport): string {
  return `${formatSeconds(r.seconds)}，产出 ${formatMoney(r.moneyGain)} 算力。`
    + (r.spent.gt(0) ? `自动采购消耗 ${formatMoney(r.spent)} 算力。` : "")
    + (r.breakthroughs ? `主线推进了 ${r.breakthroughs} 级。` : "")
    + (r.eras ? `跨越了 ${r.eras} 个纪元。` : "")
    + (state().pendingAxiom ? "已抵达纪元之墙，等待继续推进。" : "");
}
