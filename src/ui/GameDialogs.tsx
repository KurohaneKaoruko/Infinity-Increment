import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { RUN_POLICIES } from "../core/game/config";
import { previewAxiom } from "../core/game/engine";
import { formatEta, formatMoney } from "./format";
import { isDesktop, isToy } from "./target";
import { diskProblem, diskStatus, flushDesktop } from "./desktop";
import { canFullscreen, fullscreen, large, reduced, setSettings, settings, toggleFullscreen, toggleLarge, toggleReduced } from "./display";
import Icon from "./Icon";
import {
  axiomPrompt, chooseAxiom, closeSaveDialog, confirmImport, copySaveCode, dismissAxiomPrompt,
  editSaveCode, era, quitUnsaved, saveCode, saveDialog, saveFeedback, state, savedAt, saveNow, temporarySession,
} from "./gamestore";

function SettingsDialog() {
  const [message, setMessage] = createSignal("");
  const [saving, setSaving] = createSignal(false);
  const save = async () => {
    setSaving(true);
    setMessage("");
    saveNow();
    if (isDesktop) await flushDesktop();
    setSaving(false);
    setMessage(temporarySession() ? "保存失败，本次进度仅在当前窗口保留。"
      : isDesktop && diskProblem() ? "已保存到应用缓存，未写入存档文件。" : "已保存当前进度。");
  };
  return <>
    <div class="settings-hero">
      <h2 id="dialog-title">设置</h2>
      <button aria-label="关闭设置" onClick={() => setSettings(false)}><Icon name="close" /></button>
    </div>
    <div class="settings-list">
      <button role="switch" aria-checked={large()} onClick={toggleLarge}>放大文字<span class="switch-track" /></button>
      <button role="switch" aria-checked={reduced()} onClick={toggleReduced}>减少动态效果<span class="switch-track" /></button>
      <Show when={canFullscreen()}>
        <button role="switch" aria-checked={fullscreen()} onClick={() => void toggleFullscreen()
          .catch(() => setMessage("当前窗口无法切换全屏。"))}>全屏显示 <kbd>F</kbd><span class="switch-track" /></button>
      </Show>
    </div>
    <div class="settings-save">
      <div><strong>{temporarySession() ? "临时游玩" : "本地存档"}</strong>
        <div class="dim">{temporarySession() ? "本次进度无法写入设备" : savedAt()
          ? "上次保存于 " + new Date(savedAt()!).toLocaleTimeString("zh-CN", { hour12: false }) : "等待自动保存"}</div>
      </div>
      <button disabled={saving() || (temporarySession() && !(isDesktop && diskStatus() === "failed"))} onClick={save}>
        <Icon name="save" />{saving() ? "保存中…" : "立即保存"}</button>
    </div>
    <div class="dim settings-note">每 15 秒自动保存。离线最多结算 24 小时，主线正常推进，算力按 50% 计入。{isToy && "进度仅保存在当前设备，清除站点数据会丢失存档。"}</div>
    {isDesktop && <div class="settings-note" classList={{ gold: diskStatus() !== "ready" }}>
      {diskStatus() === "ready" ? "本地文件已同步" : diskStatus() === "writing" ? "正在写入存档文件…"
        : "存档文件暂不可用，请导出存档码备份。"}
    </div>}
    <div role="status" class="gold">{message()}</div>
    <details class="about"><summary>玩法与快捷键</summary>
      <p>机器会自动购买，到达目标后换级。商店升级跨级保留，小游戏只提供额外奖励，挂机可以完成全部主线。</p>
      <p>按 Z 进入或退出专注挂机。按 Esc 关闭弹窗。减少动态效果也会遵循系统设置。</p>
    </details>
    <details class="about"><summary>第三方许可</summary><pre>{import.meta.env.THIRD_PARTY_NOTICES}</pre></details>
  </>;
}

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
    if (settings()) setSettings(false);
    else if (saveDialog()) closeSaveDialog();
    else dismissAxiomPrompt();
  };
  onMount(() => {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  });
  return (
    <dialog ref={dialog} class="modal panel" aria-labelledby="dialog-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <Show when={settings()}><SettingsDialog /></Show>
      <Show when={axiomPrompt()}><AxiomDialog /></Show>
      {!isToy && <Show when={saveDialog()}>
        <h2 id="dialog-title">{saveDialog() === "export" ? "导出存档码" : "导入存档码"}</h2>
        {isDesktop && <Show when={quitUnsaved()}><p class="gold" role="alert">无法保存当前进度。退出前请先复制存档码。</p></Show>}
        <p class="dim">{saveDialog() === "import" ? "导入会替换当前进度，并从导入时重新计时。" : "复制并妥善保存这段代码，可在其他设备上恢复进度。"}</p>
        <textarea class="code-area" aria-label="存档码" readonly={saveDialog() === "export"}
          value={saveCode()} onInput={e => editSaveCode(e.currentTarget.value)}
          placeholder={saveDialog() === "import" ? "在此粘贴存档码…" : ""} spellcheck={false} />
        <div role="status" class="gold">{saveFeedback()}</div>
        <div class="dialog-row">
          <Show when={saveDialog() === "export"} fallback={
            <button class="primary" disabled={!saveCode().trim()} onClick={() => confirmImport(saveCode())}>导入</button>
          }><button class="primary" onClick={copySaveCode}>复制到剪贴板</button></Show>
          <button onClick={closeSaveDialog}>{isDesktop && quitUnsaved() ? "取消退出" : "关闭"}</button>
          {isDesktop && <Show when={quitUnsaved()}>{quit => <button onClick={() => quit()()}>仍要退出</button>}</Show>}
        </div>
      </Show>}
    </dialog>
  );
}
