import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { PULSE_MAX_CHARGES, PULSE_MONEY_SECONDS, PULSE_PROGRESS_SECONDS } from "../core/game/config";
import { canUsePulse, pulseCharges, pulseReadyIn } from "../core/game/pulse";
import { moneyRate } from "../core/game/engine";
import { CHAPTERS, PUZZLES, PUZZLES_PER_CHAPTER } from "../core/game/puzzles";
import {
  currentChapter, nextUnsolved, REWARD_SECONDS,
  SPEED_BONUS_PERCENT, unlockedCount, type Practice,
} from "../core/game/practice";
import { choosePuzzle, makeMove, notice, pulseAction, speedBonus, state, undoPuzzle } from "./gamestore";
import { formatMoney } from "./format";
import Icon from "./Icon";
import RelayPanel from "./RelayPanel";
import PuzzleReview from "./PuzzleReview";

const book = () => state().practice;
const completed = (i: number) => book().solved.includes(i);
const chapterNumber = () => Math.floor(book().selected / PUZZLES_PER_CHAPTER);
const pad = (n: number) => String(n).padStart(2, "0");

export default function PracticePanel(props: { back: () => void; relay: boolean; setRelay: (v: boolean) => void }) {
  const openRelay = () => props.setRelay(true);
  return <>
    <div class="practice-modes" role="group" aria-label="奖励小游戏">
      <button aria-pressed={!props.relay} onClick={() => props.setRelay(false)}><Icon name="book" />章节推演</button>
      <button aria-pressed={props.relay} onClick={openRelay}><Icon name="bolt" />数列接力</button>
      <span class="dim">可选奖励 · 跳过小游戏也能一路挂机</span>
    </div>
    <PulseRewards />
    <Show when={props.relay} fallback={<BookPanel back={props.back} relay={openRelay} />}>
      <RelayPanel back={props.back} />
    </Show>
  </>;
}

function PulseRewards() {
  const charges = () => pulseCharges(state());
  return <details class="panel pulse-rewards">
    <summary>可选脉冲奖励 <b>{charges()} / {PULSE_MAX_CHARGES}</b></summary>
    <p class="dim">推进与补给共用次数，在线及离线均可充能。<Show when={pulseReadyIn(state()) > 0}>下次充能约 {pulseReadyIn(state())} 秒。</Show></p>
    <div class="pulse-actions">
      <button disabled={!canUsePulse(state(), "progress")} onClick={() => pulseAction("progress")}>推进 +{PULSE_PROGRESS_SECONDS} 秒</button>
      <button disabled={!canUsePulse(state(), "money")} onClick={() => pulseAction("money")}>补给 +{PULSE_MONEY_SECONDS} 秒产出</button>
    </div>
    <p class="dim">推进只作用于已部署的机器，并在下一检查点停下。</p>
  </details>;
}

function BookPanel(props: { back: () => void; relay: () => void }) {
  // The engine ticks ten times per second. Search only when a move actually changed.
  const practice = createMemo(book);
  const selected = () => practice().selected;
  const moves = () => practice().moves;
  const question = createMemo(() => PUZZLES[selected()]!);
  const view = createMemo(() => question().view(moves())!);
  const path = createMemo(() => question().solve(moves()));
  const chapter = () => CHAPTERS[chapterNumber()]!;
  const [hintAt, setHintAt] = createSignal<Practice>();
  const [reward, setReward] = createSignal<{ run: Practice; value: string }>();
  const gain = () => reward()?.run === practice() ? reward()?.value : undefined;
  const hint = () => hintAt() === practice() ? path()?.[0] : undefined;
  const next = () => nextUnsolved(state());
  const play = (i: number) => {
    if (!view().available[i]) return;
    const value = makeMove(i);
    if (value) setReward({ run: practice(), value });
  };
  const choose = (i: number) => choosePuzzle(i);
  const pickChapter = (i: number) => {
    const start = i * PUZZLES_PER_CHAPTER;
    const unfinished = CHAPTERS[i]!.puzzles.findIndex((_, j) => !completed(start + j));
    choose(start + Math.max(0, unfinished));
  };
  function shortcuts(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || document.querySelector(".modal")) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (/^[1-4]$/.test(e.key)) play(Number(e.key) - 1);
    else if (e.key === "Backspace") { e.preventDefault(); undoPuzzle(); }
  }
  onMount(() => {
    document.addEventListener("keydown", shortcuts);
    onCleanup(() => document.removeEventListener("keydown", shortcuts));
  });
  return (
    <div class="dashboard practice-layout">
      <section class="panel challenge">
        <div class="panel-title">
          <span>第 {pad(chapterNumber() + 1)} 章 · {chapter().name}</span>
          <span>{moves().length} / {question().limit} 步</span>
        </div>
        <h1>{question().title}</h1>
        <div class="board-math grid-paper" classList={{ success: view().solved, long: question().target.length > 10 || view().trail.at(-1)!.length > 10 }}>
          <div><span class="dim">{moves().length ? "当前值" : "起点"}</span><strong>{view().trail.at(-1)}</strong>
            <Show when={view().parameters}>{p => <small>k = {p().current[0]}, n = {p().current[1]}</small>}</Show>
          </div>
          <Icon name={view().solved ? "check" : "right"} size={24} />
          <div><span class="dim">目标值</span><strong>{question().target}</strong>
            <Show when={view().parameters}>{p => <small>k = {p().target[0]}, n = {p().target[1]}</small>}</Show>
          </div>
        </div>
        <div class="trail" aria-label="推演过程">
          <For each={view().trail}>{(value, i) => <span class="trail-step">
            <Show when={i() > 0}><span class="trail-op">{question().labels[moves()[i() - 1]!]}</span></Show>
            <span>{value}</span>
          </span>}</For>
          <Show when={!moves().length}><span class="dim">← 从这里出发，选择下方运算</span></Show>
        </div>
        <div class="operations">
          <For each={question().labels}>{(op, i) => (
            <button aria-label={op} disabled={!view().available[i()]} classList={{ suggested: hint() === i() }}
              onClick={() => play(i())}><kbd>{i() + 1}</kbd>{op}</button>
          )}</For>
        </div>
        <div class="puzzle-actions">
          <button disabled={!moves().length} onClick={undoPuzzle}><Icon name="undo" />撤销</button>
          <button disabled={!moves().length} onClick={() => choose(selected())}><Icon name="reset" />重试</button>
          <button disabled={!path()?.length} onClick={() => setHintAt(practice())}><Icon name="hint" />提示</button>
        </div>
        <div class="feedback" role="status" classList={{ won: view().solved, stuck: path() === null }}>
          <Show when={view().solved} fallback={
            <Show when={path() !== null} fallback={moves().length >= question().limit
              ? "步数用完了，撤销上一步或重试。" : "剩余步数内无法到达目标，试试撤销。"}>
              {hint() !== undefined ? "下一步试试「" + question().labels[hint()!] + "」。" : chapter().tip}
            </Show>
          }>
            <b>{gain() ? "首通成功！+" + gain() + " 算力，推进速度永久 +" + SPEED_BONUS_PERCENT + "%" : "推演完成，首通奖励已领取。"}</b>
            <Show when={next() !== null} fallback={
              <div class="book-finished">
                <button onClick={props.back}>返回运算</button>
                <button class="primary" onClick={props.relay}>数列接力 <Icon name="right" /></button>
              </div>
            }><button class="primary" onClick={() => choose(next()!)}>下一道未解题 <Icon name="right" /></button></Show>
          </Show>
        </div>
        <Show when={!view().solved}>
          <div class="reward dim">{completed(selected()) ? "本题已通关，可以重练或查看解题回顾。奖励仅发放一次。" :
            "首通奖励约 " + formatMoney(moneyRate(state()).mul(REWARD_SECONDS)) + " 算力（" + REWARD_SECONDS + " 秒产出）和永久 +" + SPEED_BONUS_PERCENT + "% 推进速度。"}</div>
        </Show>
        <Show keyed when={completed(selected()) && practice()}>
          {run => <PuzzleReview run={run} lesson={chapter().lesson} />}
        </Show>
        <Show when={notice()}><div class="practice-notice" role="status">{notice()}</div></Show>
      </section>
      <aside class="panel chapters">
        <div class="panel-title"><span>推演题册</span><span>{book().solved.length} / {PUZZLES.length}</span></div>
        <select aria-label="选择章节" value={chapterNumber()} onChange={e => pickChapter(Number(e.currentTarget.value))}>
          <For each={CHAPTERS}>{(c, i) => (
            <option value={i()} disabled={i() > currentChapter(state())}>
              {pad(i() + 1)} · {c.name}　{i() > currentChapter(state()) ? "未解锁" : c.puzzles.filter((_, j) => completed(i() * PUZZLES_PER_CHAPTER + j)).length + " / " + PUZZLES_PER_CHAPTER}
            </option>
          )}</For>
        </select>
        <div class="chapter-list">
          <For each={chapter().puzzles}>{(p, i) => {
            const id = () => chapterNumber() * PUZZLES_PER_CHAPTER + i();
            return <button classList={{ active: selected() === id() }} aria-pressed={selected() === id()}
              onClick={() => { if (id() !== selected()) choose(id()); }}>
              <span class="dim">{pad(i() + 1)}</span>{p.title}
              <Show when={completed(id())}><Icon name="check" /></Show>
            </button>;
          }}</For>
        </div>
        <div class="book-stats">
          <span>已开放 {unlockedCount(state())} 题</span><strong>推进 +{speedBonus()}%</strong>
        </div>
        <p class="dim">{unlockedCount(state()) < PUZZLES.length ? "主线每升一级或进入新纪元，会解锁下一章。" : "所有章节均已开放。"}切换题目会清空当前步骤。</p>
        <button class="back-ops" onClick={props.back}>返回运算 <Icon name="right" /></button>
      </aside>
    </div>
  );
}
