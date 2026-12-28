import { createMemo, For, onMount, Show } from "solid-js";
import { RUN_POLICIES } from "../core/game/config";
import { previewAxiom } from "../core/game/engine";
import { formatEta, formatMoney } from "./format";
import {
  axiomPrompt, chooseAxiom, closeSaveDialog, confirmImport, copySaveCode, dismissAxiomPrompt,
  editSaveCode, era, saveCode, saveDialog, saveFeedback, state,
} from "./gamestore";

function AxiomDialog() {
  const current = createMemo(() => previewAxiom(state(), state().policy));
  return <>
    <h2 id="dialog-title">运行策略</h2>
    <p class="dim">{era().name} · 选择后立即生效，自动部署时跨纪元沿用。</p>
    <div class="axiom-row">
      <For each={RUN_POLICIES}>{a => {
        const preview = createMemo(() => previewAxiom(state(), a.id));
        return <button class="axiom-card" data-axiom={a.id} onClick={() => chooseAxiom(a.id)}>
          <strong>{a.name}{state().policy === a.id ? " · 当前" : ""}</strong>
          <span>{a.desc}</span>
          <Show when={preview()}>{p => <span class="axiom-stats">
            <span>每秒产出<b>{formatMoney(p().income)}</b></span>
            <span>下一台<b>{p().wait > 0 ? formatEta(p().wait) : "可立即部署"}</b></span>
            <span>系数阈值<b>{formatMoney(p().threshold)}</b></span>
            <span>加购后达标<b>{formatEta(p().eta)}</b></span>
          </span>}</Show>
        </button>;
      }}</For>
    </div>
    <Show when={current()}>{p => <p class="axiom-note dim">
      下一台需 {formatMoney(p().cost)} 算力。保持现状时每秒产出 {formatMoney(p().income)}，部署后预计 {formatEta(p().eta)} 达标。
    </p>}</Show>
    <div class="dialog-row">
      <Show when={state().policy}><button onClick={() => chooseAxiom(null)}>恢复默认策略</button></Show>
      <button onClick={dismissAxiomPrompt}>保持现状</button>
    </div>
  </>;
}

// A native modal keeps focus inside the active decision, even on a keyboard.
export default function GameDialogs() {
  let dialog!: HTMLDialogElement;
  const close = () => {
    if (saveDialog()) closeSaveDialog();
    else dismissAxiomPrompt();
  };
  onMount(() => dialog.showModal());
  return (
    <dialog ref={dialog} class="modal panel" aria-labelledby="dialog-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <Show when={axiomPrompt()}><AxiomDialog /></Show>
      <Show when={saveDialog()}>
        <h2 id="dialog-title">{saveDialog() === "export" ? "导出存档码" : "导入存档码"}</h2>
        <p class="dim">{saveDialog() === "import" ? "导入会替换当前进度，并从导入时重新计时。" : "复制并妥善保存这段代码，可在其他设备上恢复进度。"}</p>
        <textarea class="code-area" aria-label="存档码" readonly={saveDialog() === "export"}
          value={saveCode()} onInput={e => editSaveCode(e.currentTarget.value)}
          placeholder={saveDialog() === "import" ? "在此粘贴存档码…" : ""} spellcheck={false} />
        <div role="status" class="gold">{saveFeedback()}</div>
        <div class="dialog-row">
          <Show when={saveDialog() === "export"} fallback={
            <button class="primary" disabled={!saveCode().trim()} onClick={() => confirmImport(saveCode())}>导入</button>
          }><button class="primary" onClick={copySaveCode}>复制到剪贴板</button></Show>
          <button onClick={closeSaveDialog}>关闭</button>
        </div>
      </Show>
    </dialog>
  );
}
