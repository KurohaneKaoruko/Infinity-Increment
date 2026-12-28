import { createMemo, createSignal, For, Show } from "solid-js";
import { MONEY_GENS } from "../core/game/config";
import { BUDGET_SHARES, PAYBACK_MINUTES, deploymentWait, planInvestment, type BudgetShare, type PaybackMinutes } from "../core/game/investment";
import { eraFrontier } from "../core/game/engine";
import { confirmInvestment, state } from "./gamestore";
import { formatEta, formatMoney } from "./format";
import Icon from "./Icon";

export default function InvestmentPlanner() {
  const [open, setOpen] = createSignal(false);
  return <section class="investment">
    <button class="investment-toggle" aria-expanded={open()} aria-controls={open() ? "investment-plan" : undefined}
      onClick={() => setOpen(v => !v)}>
      <Icon name="compute" />组合试算 <span class="dim">按回本时间搭配</span><Icon name="chevron" size={14} />
    </button>
    <Show when={open()}><Plan /></Show>
  </section>;
}

function Plan() {
  const [share, setShare] = createSignal<BudgetShare>(50);
  const [minutes, setMinutes] = createSignal<PaybackMinutes>(10);
  const [snapshot, setSnapshot] = createSignal(state());
  const [status, setStatus] = createSignal<"ready" | "bought" | "expired">("ready");
  const order = createMemo(() => planInvestment(snapshot(), share(), minutes()));
  const wait = createMemo(() => {
    const effect = deploymentWait(snapshot(), order());
    return effect && Math.ceil(effect.before) !== Math.ceil(effect.after) ? effect : null;
  });
  const duration = (seconds: number) => seconds > 0 ? formatEta(seconds) : "可立即部署";
  const frontier = createMemo(() => eraFrontier(snapshot())?.index);
  const maxCount = createMemo(() => Math.max(1, ...order().counts));
  const expired = () => status() === "expired" || snapshot().gens !== state().gens ||
    snapshot().drivers !== state().drivers || snapshot().eraGens !== state().eraGens || frontier() !== eraFrontier(state())?.index ||
    snapshot().rung !== state().rung || snapshot().era !== state().era || snapshot().axiom !== state().axiom ||
    order().cost.gt(state().money.mul(share() / 100));
  const refresh = () => {
    setSnapshot(state());
    setStatus("ready");
  };
  const buy = () => {
    if (status() !== "ready" || expired()) return;
    setStatus(confirmInvestment(order()) ? "bought" : "expired");
  };
  return <div id="investment-plan">
    <div class="investment-controls">
      <label>预算上限<select value={share()} onChange={e => { setShare(Number(e.currentTarget.value) as BudgetShare); refresh(); }}>
        <For each={BUDGET_SHARES}>{n => <option value={n}>{n}%</option>}</For>
      </select></label>
      <label>单台回本上限<select value={minutes()} onChange={e => { setMinutes(Number(e.currentTarget.value) as PaybackMinutes); refresh(); }}>
        <For each={PAYBACK_MINUTES}>{n => <option value={n}>{n} 分钟</option>}</For>
      </select></label>
      <button onClick={refresh}><Icon name="reset" size={15} />重新试算</button>
    </div>
    <p class="dim">按试算时的余额和倍率，最多花 {formatMoney(order().budget)} 算力。每次挑预算内回本最快的一台，再重算相邻档位的增产。</p>
    <Show when={order().count} fallback={
      <p role="status" class="plan-status">{order().nextCost ? "预算不足，至少需要 " + formatMoney(order().nextCost!) + " 算力。可提高预算比例或稍后重新试算。" :
        "暂无符合条件的生成器。试试放宽回本上限，或等主线倍率提高后再试。"}</p>
    }>
      <div class="investment-chart grid-paper" role="group" aria-label="各档新增台数和总价">
        <div class="investment-row investment-head dim"><span>档位</span><span /><span>新增</span><span>花费</span></div>
        <For each={MONEY_GENS}>{(g, i) => <div class="investment-row">
          <span>{g.name}</span>
          <span class="investment-bar" aria-hidden="true"><span style={{ width: order().counts[i()]! / maxCount() * 100 + "%" }} /></span>
          <b>×{order().counts[i()]}</b>
          <span class="dim">{formatMoney(order().costs[i()]!)}</span>
        </div>}</For>
      </div>
      <div class="investment-summary">
        <span>预计增产 <b>+{formatMoney(order().increase)}/s</b></span>
        <Show when={order().payback}>{v => <span>整批回本 <b>{v().lt(1) ? "＜1 秒" : "约 " + formatEta(v().toNumber())}</b></span>}</Show>
      </div>
      <div class="plan-status" role="status">
        <Show when={status() !== "bought"} fallback={<>已购买 {order().count} 台，花费 {formatMoney(order().cost)} 算力。</>}>
          <Show when={!expired()} fallback="预算、档位或进度已有变化，请重新试算。">
            <Show when={wait()}>{w => <p classList={{ gold: w().after > w().before, dim: w().after <= w().before }}>
              按试算时的倍率，下一台{snapshot().phase === "era" ? "纪元生成器" : "机器"} · {duration(w().before)} → {duration(w().after)}
            </p>}</Show>
            <button class="primary buy-investment" onClick={buy}>购买组合 ×{order().count} <span>花费 {formatMoney(order().cost)} 算力</span></button>
          </Show>
        </Show>
      </div>
    </Show>
  </div>;
}
