import { createMemo, createSignal, For, Show } from "solid-js";
import {
  state, notice, offline, axiomPrompt, saveDialog, theme, lbStatus, era,
  omegaMeter, climbing, rung, climbText, incomeParts, bootGame, clickAction,
  buyGen, buyClick, toggleTheme, openSaveDialog, temporarySession, dismissOffline, offlineSummary, toggleAutoInvestment,
} from "./gamestore";
import { formatOrd } from "../core/ordinal/format";
import { formatEta, formatMoney } from "./format";
import { clickUpgradeCost, MONEY_GENS, CLICK_UPGRADE, TIER_BOOST, runPolicy } from "../core/game/config";
import { isAdvancing, moneyRate, clickValue, shopOffers, type BuyAmount } from "../core/game/engine";
import { STATIC_ERAS } from "../core/game/eras";
import { CODEX, findCodex, searchCodex } from "./codex";
import OrdinalLab from "./OrdinalLab";
import InvestmentPlanner from "./InvestmentPlanner";
import BoardPanel from "./BoardPanel";
import PracticePanel from "./PracticePanel";
import OperationsPanel, { LadderStrip } from "./OperationsPanel";
import GameDialogs from "./GameDialogs";
import Icon, { type IconName } from "./Icon";
import { isDesktop, isToy, isWeb } from "./target";
import { diskProblem } from "./desktop";
import { focused, settings, setSettings, toggleFocus } from "./display";
import FocusPanel from "./FocusPanel";

type Tab = "ops" | "practice" | "shop" | "ladder" | "board" | "codex";
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "ops", label: "运算", icon: "terminal" },
  { id: "shop", label: "商店", icon: "shop" },
  { id: "ladder", label: "阶梯", icon: "ladder" },
  { id: "codex", label: "图鉴", icon: "book" },
  { id: "practice", label: "小游戏", icon: "puzzle" },
  ...(isWeb ? [{ id: "board", label: "排行榜", icon: "board" } as const] : []),
];

export default function App() {
  bootGame();
  const [tab, setTab] = createSignal<Tab>("ops");
  const [relayMode, setRelayMode] = createSignal(false);
  const navigate = (page: Tab) => {
    setTab(page);
    document.documentElement.scrollTop = 0;
  };
  const reading = () => climbing() ? climbText() : formatOrd(state().alpha);
  const live = () => isAdvancing(state());
  return (
    <div class="crt" classList={{ "focus-view": focused() }}>
      <Show when={!!(axiomPrompt() || saveDialog() || settings())}><GameDialogs /></Show>
      <header>
        <div class="header-top">
          <div class="brand">
            <svg width="35" height="24" viewBox="0 0 36 24" aria-hidden="true">
              <path d="M18 12C10-1 2 4 2 12S10 25 18 12 34-1 34 12 26 25 18 12Z" fill="none" stroke="currentColor" stroke-width="2.6" />
            </svg>
            <span class="title">INFINITY<span>://terminal</span></span>
          </div>
          <div class="tools">
            {!isToy && <Show when={!focused()}>
              <button class="export-save" onClick={() => openSaveDialog("export")} aria-label="导出存档码"><Icon name="save" />导出</button>
              <button onClick={() => openSaveDialog("import")} aria-label="导入存档码">导入</button>
            </Show>}
            <button class="focus-toggle" onClick={toggleFocus} aria-pressed={focused()}
              aria-label={focused() ? "退出专注" : "专注挂机"} title="专注挂机 (Z)">
              <Icon name="focus" /><span>{focused() ? "退出专注" : "专注"}</span>
            </button>
            <button class="theme-toggle" onClick={toggleTheme} aria-label={theme() === "dark" ? "切换到亮色" : "切换到暗色"}>
              <Icon name={theme() === "dark" ? "sun" : "moon"} /><span>{theme() === "dark" ? "亮色" : "暗色"}</span>
            </button>
            <button class="settings-toggle" onClick={() => setSettings(true)} aria-label="设置" title="设置">
              <Icon name="settings" /><span>设置</span>
            </button>
          </div>
        </div>
        <Show when={temporarySession() || (isDesktop && diskProblem())}>
          <div class="storage-warning" role="alert">
            <span>{temporarySession() ? <>本地存储不可用，当前进度仅在本页保留。{!isToy && "关闭或刷新前请导出存档。"}</>
              : "存档文件暂不可用，进度仅保存在应用缓存中。请导出备份。"}</span>
            {!isToy && <button onClick={() => openSaveDialog("export")}>立即导出</button>}
          </div>
        </Show>
        <Show when={!focused()}>
        <div class="status-line panel">
          <div class="reading">
            <div class="dim"><span class="live-dot" classList={{ paused: !live() }} />
              {climbing() ? "当前数值 · 第 " + rung().n + " 级" : "α · " + era().short + " · 转生 " + state().transcends + " 次"}
              <Show when={!climbing() && state().policy}> · {runPolicy(state().policy)?.name}</Show>
            </div>
            <Show when={!climbing() && state().alpha.length > 1 && reading().length > 22}
              fallback={<strong class="alpha">{reading()}</strong>}>
              <details class="expanded-alpha">
                <summary title="查看完整序数"><strong class="alpha">{formatOrd(state().alpha.slice(0, 1))}</strong>
                  <span>另有 {state().alpha.length - 1} 项</span></summary>
                <div>{reading()}</div>
              </details>
            </Show>
          </div>
          <div class="balance"><div class="dim">算力预算</div><strong>{formatMoney(state().money)}</strong></div>
          <div class="income"><div class="dim">每秒产出</div><strong>+{formatMoney(moneyRate(state()))}<small>/s</small></strong></div>
          <button class="manual" onClick={clickAction}>
            <Icon name="compute" size={18} />手动计算 <b>+{clickValue(state())}</b>
          </button>
        </div>
        <nav class="tabs" aria-label="游戏页面">
          <For each={TABS}>{t => (
            <Show when={t.id !== "board" || lbStatus() === "ready" || lbStatus() === "error"}>
              <button class="tab" classList={{ active: tab() === t.id }} data-tab={t.id}
                aria-current={tab() === t.id ? "page" : undefined} onClick={() => navigate(t.id)}>
                <Icon name={t.icon} />{t.label}
              </button>
            </Show>
          )}</For>
        </nav>
        </Show>
      </header>
      <main>
        <Show when={offline()}>{r => <section class="panel offline-report" aria-label="离线结算">
          <Icon name="clock" size={21} />
          <div><strong>离线结算</strong> {offlineSummary(r())}
            <div class="dim">离线产出 50% · 主线正常推进 · 最长 24 小时</div>
          </div>
          <button class="text-link" aria-label="收起离线结算" onClick={dismissOffline}><Icon name="close" /></button>
        </section>}</Show>
        <Show when={!focused()} fallback={<FocusPanel deploy={() => navigate("ops")} />}>
        <Show when={tab() === "ops"}><OperationsPanel ladder={() => navigate("ladder")} shop={() => navigate("shop")} /></Show>
        <Show when={tab() === "practice"}><PracticePanel back={() => navigate("ops")} relay={relayMode()} setRelay={setRelayMode} /></Show>
        <Show when={tab() === "shop"}><ShopPanel /></Show>
        <Show when={tab() === "ladder"}>
          <div class="dashboard panorama">
            <section class="panel"><div class="panel-title">运算阶梯 <span>点选任一级试算</span></div><LadderStrip interactive /></section>
            <section class="panel">
              <div class="panel-title">里程碑</div>
              <div class="meter-stats">有限阶梯 → ω <strong>{(omegaMeter() * 100).toFixed(2)}%</strong></div>
              <p class="dim">百分比表示游戏路线的完成度。大基数路线会继续延伸。</p>
              <EraRoadmap />
              <p>{era().wallDesc}</p>
            </section>
          </div>
        </Show>
        {isWeb && <Show when={tab() === "board"}><BoardPanel /></Show>}
        <Show when={tab() === "codex"}><CodexPanel /></Show>
        </Show>
      </main>
      <Show when={!focused() && tab() !== "practice" && tab() !== "shop" && tab() !== "ops" && notice()}>
        <div class="notice" role="status">{notice()}</div>
      </Show>
    </div>
  );
}

function ShopPanel() {
  const income = createMemo(incomeParts);
  const [amount, setAmount] = createSignal<BuyAmount>(climbing() ? 1 : "max");
  const offers = createMemo(() => shopOffers(state(), amount()));
  const clickCost = () => clickUpgradeCost(state().clickLevel);
  const upgradedClick = () => clickValue({ ...state(), clickLevel: state().clickLevel + 1 });
  const clicksToRecover = () => Math.ceil(clickCost() / (upgradedClick() - clickValue(state())));
  return (
    <div class="dashboard shop">
      <section class="panel">
        <div class="panel-title">算力生成器
          <div class="amounts" role="group" aria-label="购买数量">
            <For each={[1, 10, "max"] as const}>{n => (
              <button aria-pressed={amount() === n} onClick={() => setAmount(n)}>{n === "max" ? "最大" : "×" + n}</button>
            )}</For>
          </div>
        </div>
        <For each={MONEY_GENS}>{(g, i) => {
          const owned = () => state().gens[i()] ?? 0;
          const quote = () => offers()[i()];
          const count = () => quote()?.count ?? 0;
          const cost = () => quote() ? formatMoney(quote()!.cost) : "已封顶";
          return (
            <div class="shop-item">
              <div class="shop-info">
                <div><b>{g.name}</b> <span class="dim">×{owned()}</span></div>
                <span class="delta">
                  <Show when={quote()}>{q => <>
                    实际 +{formatMoney(q().increase)}/s
                    <Show when={q().payback}>{t => <small classList={{ gold: q().fastest }}>
                      {q().fastest ? "最快回本" : "回本"} {t().lt(1) ? "＜1 秒" : "约 " + formatEta(t().toNumber())}
                    </small>}</Show>
                  </>}</Show>
                </span>
                <button disabled={!quote()?.affordable} onClick={() => buyGen(i(), amount())}
                  aria-label={"购买" + count() + "台" + g.name + "，" + cost() + " 算力"}>
                  <Show when={amount() !== 1 && count() > 0}>×{count()} </Show><Icon name="bolt" size={14} />{cost()}
                </button>
              </div>
              <p class="dim">{g.what} 基础产出 +{g.baseRate}/s。
                <Show when={i() > 0}>每台额外提升{MONEY_GENS[i() - 1]!.name} {TIER_BOOST * 100}%。</Show>
              </p>
            </div>
          );
        }}</For>
        <div class="shop-item">
          <div class="shop-info">
            <div><b>{CLICK_UPGRADE.name}</b> <span class="dim">Lv.{state().clickLevel}</span></div>
            <span class="delta">每次点击 +{clickValue(state())}</span>
            <button aria-label="升级手动算力" onClick={buyClick} disabled={!Number.isFinite(clickCost()) || state().money.lt(clickCost())}>
              <Icon name="bolt" size={14} />{formatMoney(clickCost())}
            </button>
          </div>
          <p class="dim"><Show when={Number.isFinite(clickCost())} fallback="手动算力已封顶。">
            升级后每次点击获得 {formatMoney(upgradedClick())} 算力，约 {formatMoney(clicksToRecover())} 次点击回本。
          </Show></p>
        </div>
        <InvestmentPlanner />
      </section>
      <aside class="panel income-parts">
        <div class="panel-title">产出明细</div>
        <div>基础产出 <b>{formatMoney(income().base)}/s</b></div>
        <div>位置倍率 <b>×{formatMoney(income().position)}</b></div>
        <div>转生倍率 <b>×{income().prestige}</b></div>
        <div>策略倍率 <b>×{income().policy}</b></div>
        <div class="gold">总产出 <b>{formatMoney(income().total)}/s</b></div>
        <p class="dim">回本时间 = 总价 ÷ 每秒增产，按当前倍率估算，已计入相邻档位的加成。金色标出当前买得起且回本最快的方案。</p>
        <p class="dim">算力生成器跨级保留。</p>
        <label class="auto-invest">
          <input type="checkbox" checked={state().autoInvest} onChange={toggleAutoInvestment} /> 自动采购生成器
        </label>
        <p class="dim">{state().autoDeploy ? "开启后，自动采购会保留下一台主线机器的预算。" : "自动部署已关闭。开启自动部署后才会自动采购。"}</p>
        <Show when={notice()}><p class="practice-notice" role="status">{notice()}</p></Show>
      </aside>
    </div>
  );
}

/** the endless chain of notation systems, walked so far */
function EraRoadmap() {
  const idx = () => state().era;
  const climbingNow = () => state().phase === "climb";
  return (
    <div class="roadmap">
      <div class="panel-title">纪元链</div>
      <div class="roadmap-item" classList={{ current: climbingNow() }}>
        <span class="dim">{climbingNow() ? "▸" : "✔"}</span> 运算阶梯 · 0 → ω
        <span class="dim"> → Γ₀</span>
      </div>
      <For each={STATIC_ERAS.slice(1)}>
        {(e, i) => {
          const n = i() + 1;
          return (
            <div class="roadmap-item" classList={{ done: n < idx(), current: !climbingNow() && n === idx() }}>
              <span class="dim">{n < idx() ? "✔" : n === idx() && !climbingNow() ? "▸" : "·"}</span> {e.name}
              <span class="dim"> → {e.wallName}</span>
            </div>
          );
        }}
      </For>
      <div
        class="roadmap-item"
        classList={{
          done: idx() > STATIC_ERAS.length - 1,
          current: !climbingNow() && idx() >= STATIC_ERAS.length,
        }}
      >
        <span class="dim">{!climbingNow() && idx() >= STATIC_ERAS.length ? "▸" : "·"}</span> 纪元 IV+ ·
        大基数无尽阶梯
        <span class="dim"> → 持续延伸</span>
      </div>
    </div>
  );
}

function CodexPanel() {
  const [entry, setEntry] = createSignal(findCodex("omega")!);
  const [query, setQuery] = createSignal("");
  const matches = createMemo(() => searchCodex(query()));
  const choose = (id: string) => {
    const item = findCodex(id);
    if (item) setEntry(item);
  };
  return (
    <div class="codexpanel">
      <aside class="panel codex-index">
        <div class="panel-title">数学图鉴 <span>{CODEX.length} 个词条</span></div>
        {!isToy && <input type="search" aria-label="搜索图鉴" placeholder="查找名称或符号，如 Γ₀" value={query()}
          onInput={e => setQuery(e.currentTarget.value)}
          onKeyDown={e => {
            if (e.isComposing) return;
            if (e.key === "Enter" && matches().length) setEntry(matches()[0]!);
            if (e.key === "Escape") setQuery("");
          }} />}
        <div class="codex-list">
          <For each={matches()} fallback={<p class="dim" role="status">没有匹配的词条。试试「序数」或「ω」。</p>}>
            {c => <button class="codex-term" aria-pressed={entry() === c} onClick={() => setEntry(c)}>{c.title}</button>}
          </For>
        </div>
        <select aria-label="选择图鉴词条" value={entry().id} onChange={e => choose(e.currentTarget.value)}>
          <For each={CODEX}>{c => <option value={c.id}>{c.title}</option>}</For>
        </select>
      </aside>
      <div class="panel codex-content">
        <article class="codex-text" aria-live="polite"><h2>{entry().title}</h2><p>{entry().text}</p></article>
        <OrdinalLab />
      </div>
    </div>
  );
}
