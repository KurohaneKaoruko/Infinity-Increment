import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { isAdvancing } from "../core/game/engine";
import { RELAY_CAP, RELAY_CAP_SECONDS, RELAY_SECONDS, sequenceQuestion } from "../core/game/relay";
import { state, relaySeconds, playRelay, continueRelay, notice } from "./gamestore";
import Icon from "./Icon";

export default function RelayPanel(props: { back: () => void }) {
  const run = () => state().relay;
  const round = createMemo(() => run().round);
  const question = createMemo(() => sequenceQuestion(round()));
  const answered = () => run().answer !== null;
  const correct = () => answered() && question().options[run().answer!] === question().solution;
  const [preview, setPreview] = createSignal<number>();
  const [award, setAward] = createSignal<number>();
  const play = (i: number) => {
    const seconds = playRelay(i);
    if (seconds !== undefined) setAward(seconds);
  };
  const sixth = () => answered() ? question().solution : preview();
  const active = () => isAdvancing(state());
  const scale = createMemo(() => Math.max(...question().options, ...question().values));
  const height = (n: number) => 100 * n / scale() + "%";
  const next = () => {
    setPreview(undefined);
    setAward(undefined);
    continueRelay();
  };
  function shortcuts(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || document.querySelector(".modal")) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (/^[1-4]$/.test(e.key)) play(Number(e.key) - 1);
    if (e.key === "Enter" && answered() && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      next();
    }
  }
  onMount(() => {
    document.addEventListener("keydown", shortcuts);
    onCleanup(() => document.removeEventListener("keydown", shortcuts));
  });
  return (
    <div class="dashboard relay-layout">
      <section class="panel challenge relay-panel">
        <div class="panel-title"><span>第 {round() + 1} 题 · {question().family}</span><span>连对 {run().streak} 题</span></div>
        <h1>下一项是多少？</h1>
        <div class="sequence-plot grid-paper" role="img" aria-label={question().values.join("、") + "、" + (sixth() ?? "未知")}>
          <For each={question().values}>{v => <div class="seq-col">
            <strong>{v}</strong><div><span style={{ height: height(v) }} /></div>
          </div>}</For>
          <div class="seq-col last" classList={{ filled: answered() }}>
            <strong>{sixth() ?? "?"}</strong><div><span style={{ height: height(sixth() ?? 0) }} /></div>
          </div>
        </div>
        <p class="seq-clue">{question().clue}</p>
        <div class="operations seq-options">
          <For each={question().options}>{(option, i) => (
            <button aria-label={String(option)} disabled={answered()} onClick={() => play(i())}
              onMouseEnter={() => setPreview(option)} onMouseLeave={() => setPreview(undefined)}
              onFocus={() => setPreview(option)} onBlur={() => setPreview(undefined)}
              classList={{ right: answered() && option === question().solution,
                wrong: run().answer === i() && !correct() }}>
              <kbd>{i() + 1}</kbd>{option}
              <Show when={answered() && option === question().solution}><Icon name="check" /></Show>
              <Show when={run().answer === i() && !correct()}><Icon name="close" /></Show>
            </button>
          )}</For>
        </div>
        <div role="status" class="feedback seq-feedback" classList={{ won: answered() }}>
          <Show when={answered()} fallback={run().charge === RELAY_CAP
            ? "双倍时间已存满，可以继续挑战连对纪录。"
            : "选出第六项，答对可累积 " + RELAY_SECONDS + " 秒双倍推进时间。"}>
            <div>
              <b classList={{ mistake: !correct() }}>{correct() ? "答对了！" : "正确答案是 " + question().solution + "。"}</b>
              <Show when={correct() && award() !== undefined}>
                <span class="gold">{award() ? "双倍推进 +" + award() + " 秒" : "双倍时间已存满"}</span>
              </Show>
              <div>{question().explanation}。</div>
            </div>
            <button class="primary" onClick={next}>下一题 <Icon name="right" /></button>
          </Show>
        </div>
        <Show when={notice()}><div class="practice-notice" role="status">{notice()}</div></Show>
      </section>
      <aside class="panel chapters relay-stats">
        <div class="panel-title"><span>双倍推进</span><span>最高连对 {run().best} 题</span></div>
        <div class="charge-readout"><Icon name="bolt" size={24} />{relaySeconds()} <small>/ {RELAY_CAP_SECONDS} 秒</small></div>
        <div class="charge-track" role="meter" aria-label="双倍推进剩余秒数" aria-valuenow={relaySeconds()}
          aria-valuemin={0} aria-valuemax={RELAY_CAP_SECONDS}>
          <div style={{ width: run().charge / RELAY_CAP * 100 + "%" }} />
        </div>
        <p class="dim">答对一题可存入 {RELAY_SECONDS} 秒，最多 {RELAY_CAP_SECONDS} 秒。答错只重置连对次数。主线停下时，剩余时间会保留。</p>
        <button class="back-ops" onClick={props.back}>
          {active() ? "查看主线进度" : "返回运算"}<Icon name="right" />
        </button>
      </aside>
    </div>
  );
}
