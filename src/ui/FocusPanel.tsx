import { createMemo, Show } from "solid-js";
import { climbForecast, eraFrontier, moneyRate } from "../core/game/engine";
import { CLIMB_LENGTH } from "../core/game/ops";
import { formatOrd } from "../core/ordinal/format";
import { climbing, climbText, era, machines, notice, rung, rungFill, state } from "./gamestore";
import { formatEta, formatMoney } from "./format";
import MachineTrack from "./MachineTrack";
import Icon from "./Icon";
import { toggleFocus } from "./display";

/** A passive view of the same simulation. Entering it never changes a purchase policy. */
export default function FocusPanel(props: { deploy: () => void }) {
  const frontier = createMemo(() => climbing() ? null : eraFrontier(state()));
  const fill = () => frontier()?.fill ?? rungFill();
  const title = () => climbing() ? rung().name : era().short;
  // The current leading term includes its coefficient. A generator describes
  // the next unit of work and may not even have been purchased yet.
  const value = () => climbing() ? climbText() : formatOrd(state().alpha.slice(0, 1));
  const stage = () => climbing() ? rung().n : frontier()!.index + 1;
  const count = () => climbing() ? machines() : stage() - ((state().eraGens[stage() - 1] ?? 0) ? 0 : 1);
  const total = () => climbing() ? CLIMB_LENGTH : era().gens.length;
  const eta = createMemo(() => climbing() ? climbForecast(state()).eta : frontier()!.eta);
  const percent = () => (fill() >= 1 ? 100 : Math.min(99.9, fill() * 100)).toFixed(1);
  const status = () => Number.isFinite(eta())
    ? formatEta(eta()) + (climbing() ? " 后突破" : " 后达标")
    : state().autoDeploy ? "积累算力中" : "等待手动部署";
  return <section class="focus-panel" aria-label="专注挂机">
    <div class="focus-heading">
      <span>{title()}　{String(stage()).padStart(2, "0")} / {total()}</span>
      <span class="dim">{state().autoDeploy ? "自动部署" : "手动部署"}</span>
    </div>
    <div class="focus-art">
      <MachineTrack count={count()} max={climbing() ? rung().maxDrivers : total()}
        expanded
        label={climbing() ? count() + " 台机器运行中" : "纪元梯级 " + stage()} />
    </div>
    <h1 classList={{ "long-value": value().length > 12 }}>{value()}</h1>
    <div class="focus-progress">
      <div class="meter-stats">
        <strong>{percent()}%</strong><span><Icon name="clock" />{status()}</span>
      </div>
      <div class="bar" role="progressbar" aria-label="本级进度" aria-valuenow={Number(percent())}>
        <div class="bar-fill" style={{ width: fill() * 100 + "%" }} />
      </div>
      <div class="meter-stats focus-income">
        <span>算力 <b>{formatMoney(state().money)}</b></span>
        <span>+{formatMoney(moneyRate(state()))}/s</span>
      </div>
    </div>
    <div class="focus-event" role="status">
      <Show when={!state().autoDeploy && !Number.isFinite(eta())} fallback={notice()}>
        <button onClick={() => { toggleFocus(); props.deploy(); }}>返回运算页部署机器</button>
      </Show>
    </div>
  </section>;
}
