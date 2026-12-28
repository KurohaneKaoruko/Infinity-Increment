import { createMemo, createSignal, For, Show } from "solid-js";
import { ERA_TARGETS, climbForecast, eraFrontier, isAdvancing, moneyRate, quoteEraDeployment, type EraTarget } from "../core/game/engine";
import { deploymentWait, quickInvestment, type Investment } from "../core/game/investment";
import type { BigNum } from "../core/bignum";
import type { EraDef } from "../core/game/eras";
import {
  CLIMB_LENGTH, CLIMB_RUNGS, FINITE_LAST, driverCost, rungArgument, rungArgumentMax, type Rung,
} from "../core/game/ops";
import { formatOrd } from "../core/ordinal/format";
import { formatMoney, formatEta } from "./format";
import {
  state, climbing, rung, rungFill, climbSpeed, machines, machineRoom, machineCost,
  machineAffordable, buyMachine, buyMachineMax, era, buyEra, eraRungStatus, speedBonus, relaySeconds, notice,
  toggleAutomation, confirmInvestment, openAxiomSettings,
} from "./gamestore";
import MachineTrack from "./MachineTrack";
import { RELAY_CAP } from "../core/game/relay";
import Icon from "./Icon";

const pad = (n: number) => String(n).padStart(2, "0");
const rate = (value: number) => +value.toFixed(value < 0.1 ? 5 : 2);
const count = (n: number) => n.toLocaleString("en-US");
const wait = (cost: number | BigNum) => formatEta(state().money.sub(cost).neg().div(moneyRate(state())).toNumber());

export default function OperationsPanel(props: { ladder: () => void; shop: () => void }) {
  return (
    <div class="dashboard">
      <div class="main-stack">
        <Show when={climbing()} fallback={<EraPanel />}><ClimbPanel /></Show>
        <QuickUpgrade shop={props.shop} />
      </div>
      <aside class="panel sidebar">
        <div class="panel-title"><span>{climbing() ? "运算阶梯" : "纪元序列"}</span>
          <button class="text-link" onClick={props.ladder}>{climbing() ? "全景与试算" : "全景"} <Icon name="chevron" size={14} /></button>
        </div>
        <Show when={climbing()} fallback={<Show keyed when={era()}>{stage => <EraMap stage={stage} />}</Show>}>
          <LadderStrip />
        </Show>
      </aside>
    </div>
  );
}

function AutoSwitch() {
  return <div class="auto-row">
    <button role="switch" class="auto-switch" aria-checked={state().autoDeploy} onClick={toggleAutomation}>
      <span class="switch-track" aria-hidden="true" />自动部署
    </button>
    <span class="dim">{state().autoDeploy
      ? climbing() ? "自动补满机器，离线也会继续" : "自动购买首台，跨纪元沿用当前策略"
      : isAdvancing(state()) ? "手动部署，已有设备继续运行" : "开启后自动购买，离线也能推进"}</span>
  </div>;
}

function Funding(props: { cost: number; label: string; deployment?: number }) {
  const fill = () => Math.min(1, state().money.div(props.cost).toNumber());
  const countdown = () => props.deployment ?? state().money.sub(props.cost).neg().div(moneyRate(state())).toNumber();
  return <div class="funding">
    <div class="meter-stats">
      <span><Icon name="chip" />{props.label} · {formatMoney(props.cost)} 算力</span>
      <strong>{fill() >= 1 ? "即将部署" : Number.isFinite(countdown()) ? formatEta(countdown()) + " 后自动部署" : "本级即将突破"}</strong>
    </div>
    <div class="funding-track" aria-hidden="true"><div style={{ width: 100 * fill() + "%" }} /></div>
  </div>;
}

/** One optional upgrade. Auto-deploy never places a shop order. */
function QuickUpgrade(props: { shop: () => void }) {
  const order = createMemo((previous: Investment | undefined) => quickInvestment(state(), previous));
  const reserve = createMemo(() => {
    const effect = deploymentWait(state(), order());
    return effect?.automatic && effect.after > effect.before;
  });
  const owned = () => state().gens.reduce((sum, n) => sum + n, 0);
  return <section class="panel quick-upgrade">
    <div class="upgrade-info">
      <div><b>算力生成器</b> <span class="dim">×{owned()}</span>
        <button class="text-link" onClick={props.shop}>商店 <Icon name="chevron" size={14} /></button>
      </div>
      <div class="dim">花费不超过一半余额，升级跨级保留</div>
    </div>
    <button class="upgrade-action" disabled={!order().count || reserve()} onClick={() => confirmInvestment(order())}>
      <Icon name="bolt" />一键增产
      <Show when={order().count && !reserve()} fallback={<small>{reserve() ? "优先自动部署" : order().nextCost ? "余额需 " + formatMoney(order().nextCost!.mul(2)) : "暂无合适升级"}</small>}>
        <small>{formatMoney(order().cost)} 算力 → +{formatMoney(order().increase)}/s</small>
      </Show>
    </button>
  </section>;
}

/** The map is a read-only preview. The purchase buttons stay on the live rung. */
function EraMap(props: { stage: EraDef }) {
  const stage = props.stage;
  const active = createMemo(() => eraFrontier(state()));
  const activeIndex = createMemo(() => active()?.index ?? -1);
  const [selected, setSelected] = createSignal<number | null>(null);
  const selectedGen = () => stage.gens[selected() ?? -1];
  const select = (i: number) => setSelected(prev => prev === i ? null : i);
  const labels = stage.gens.map(g => formatOrd([g.increment([], 1)]));
  const status = (i: number) => i < activeIndex() ? "已通过" : i === activeIndex() ? "当前梯级" : "未抵达";
  const nextWaypoint = createMemo(() => stage.gens.findIndex((g, i) => i > activeIndex() && g.waypoint));
  const move = (e: KeyboardEvent, i: number) => {
    const directions: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - 6,
      ArrowDown: i + 6, Home: 0, End: stage.gens.length - 1 };
    if (e.key === "Escape") { setSelected(null); return; }
    const next = directions[e.key];
    if (next === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const n = Math.min(Math.max(0, next), stage.gens.length - 1);
    const parent = (e.currentTarget as HTMLButtonElement).parentElement;
    parent?.querySelectorAll("button")[n]?.focus();
    setSelected(n);
  };
  return <>
    <div class="roadmap-name">{stage.name}</div>
    <div class="era-map" role="group" aria-label="点选梯级预览">
      <For each={stage.gens}>{(g, i) => <button
        classList={{ current: i() === activeIndex(), passed: i() < activeIndex(), waypoint: !!g.waypoint }}
        title={g.name} aria-label={"第 " + (i() + 1) + " 梯级 · " + status(i()) + " · " + (g.waypoint || labels[i()])}
        aria-current={i() === activeIndex() ? "step" : undefined} aria-pressed={i() === selected()}
        onClick={() => select(i())} onKeyDown={e => move(e, i())}>{pad(i() + 1)}</button>}</For>
    </div>
    <Show when={selectedGen()} fallback={<>
      <div class="dim map-hint">点选编号预览梯级与价格</div>
      <Show when={nextWaypoint() >= 0}>
        <button class="text-link waypoint-link" onClick={() => setSelected(nextWaypoint())}>
          下一航点 {pad(nextWaypoint() + 1)} · {stage.gens[nextWaypoint()]?.waypoint?.split(" · ")[0]} <Icon name="right" size={14} />
        </button>
      </Show>
      <p class="dim">本纪元终点　<strong class="gold">{stage.wallName}</strong></p>
      <p class="dim">{stage.wallDesc}</p>
    </>}>
      {gen => {
        const index = () => selected()!;
        return <div class="era-inspection">
          <div class="meter-stats"><span>第 {pad(index() + 1)} 梯级 · {status(index())}</span>
            <button class="text-link" onClick={() => setSelected(null)} aria-label="关闭梯级预览"><Icon name="close" /></button>
          </div>
          <div aria-live="polite">
            <strong>{labels[index()]}</strong>
            <Show when={gen().waypoint}><p class="gold">{gen().waypoint}</p></Show>
            <div class="meter-stats"><span>首台算力</span><b>{formatMoney(Math.ceil(gen().cost))}</b></div>
            <div class="meter-stats"><span>系数阈值</span><b>{count(active()?.threshold ?? 0)}</b></div>
            <div class="meter-stats"><span>已部署</span><b>{state().eraGens[index()] ?? 0} 台</b></div>
            <p class="dim">达标后 → {gen().wall ? stage.wallName : labels[index() + 1]}</p>
          </div>
        </div>;
      }}
    </Show>
  </>;
}

function Meter(props: { fill: number; unit: string; value: number; target: number; speed: number; eta: number }) {
  const percent = () => props.fill >= 1 ? 100 : Math.min(99.9, props.fill * 100);
  return (
    <div class="meter">
      <div class="meter-stats"><span>{props.unit} <b>{count(props.value)}</b> / {count(props.target)}</span>
        <strong>{percent().toFixed(1)}%</strong>
      </div>
      <div class="bar" role="progressbar" aria-label="本级进度" aria-valuenow={+percent().toFixed(1)}>
        <div class="bar-fill" style={{ width: props.fill * 100 + "%" }} />
      </div>
      <div class="meter-stats dim">
        <span>推进 <b>+{rate(props.speed)}/s</b><Show when={speedBonus() > 0}>　含奖励 +{speedBonus()}%</Show></span>
        <span><Icon name="clock" size={14} />{Number.isFinite(props.eta) ? formatEta(props.eta) + (climbing() ? " 后突破" : " 后达标") : state().autoDeploy ? "正在积累算力" : "等待部署"}</span>
      </div>
      <Show when={relaySeconds() > 0}>
        <div class="charge-line"><Icon name="bolt" size={14} />接力 ×2
          <div class="charge-track"><div style={{ width: state().relay.charge / RELAY_CAP * 100 + "%" }} /></div>
          {props.speed > 0 ? "剩余" : "已存"} {relaySeconds()} 秒
        </div>
      </Show>
    </div>
  );
}

function ClimbPanel() {
  const r = rung;
  const forecast = createMemo(() => climbForecast(state()));
  // The header carries the previous rung's argument forward. The bar measures
  // only work on this rung. Slow tower growth should show fractional steps.
  const completed = () => r().rate < 1 ? Math.floor(state().rungProgress * 1000) / 1000 : Math.floor(state().rungProgress);
  const full = () => machineRoom() === 0;
  return (
    <section class="panel operations-panel">
      <div class="stage grid-paper">
        <div class="stage-label">
          <div class="eyebrow">运算阶梯　{pad(r().n)} / {CLIMB_LENGTH}</div>
          <h1>{r().name}</h1>
          <div class="device-count"><Icon name="chip" />机器 <b>{machines()} / {r().maxDrivers}</b></div>
        </div>
        <MachineTrack count={machines()} max={r().maxDrivers} label={"已激活 " + machines() + " 个机器节点"} />
      </div>
      <div class="control-room">
        <Meter fill={rungFill()} unit="本级进度" value={completed()}
          target={r().threshold} speed={climbSpeed()} eta={forecast().eta} />
        <AutoSwitch />
        <Show when={!full()} fallback={
          <div class="funding complete"><Icon name="check" />本级 {machines()} 台机器全部运行中
            <span>{r().n === CLIMB_LENGTH ? "进入新纪元后使用生成器" : "普通突破后沿用机器"}</span></div>
        }>
          <Show when={state().autoDeploy} fallback={<>
            <div class="deploy-row">
              <button class="primary deploy" disabled={!machineAffordable()} onClick={buyMachine}>
                <Icon name="chip" />部署机器 <span>{formatMoney(machineCost())} 算力</span>
              </button>
              <button disabled={!machineAffordable()} onClick={buyMachineMax}>全部部署</button>
            </div>
            <div class="deploy-note dim">每台 +{r().rate}/s
              <Show when={!machineAffordable()}>　约 {wait(machineCost())} 后可部署</Show>
              <Show when={machines() === 0 && machineAffordable()}>　部署首台机器开始推进</Show>
            </div>
          </>}>
            <Funding cost={machineCost()} label={"第 " + (machines() + 1) + " 台机器"} deployment={forecast().deployment} />
          </Show>
        </Show>
        <div class="theory">
          <div><span>下一记号</span><Icon name="right" size={16} /><strong>{r().nextNotation}</strong></div>
          <Show when={notice()} fallback={<p>{r().mutation}</p>}>
            <p class="notice" role="status">{notice()}</p>
          </Show>
          <details><summary>本级原理</summary>{r().what}
            本级{r().unit}从 {count(rungArgument(r().n, 0))} 增至 {count(rungArgumentMax(r().n))}。
            {r().n === CLIMB_LENGTH ? "进入新纪元后改用生成器，保留算力和商店升级。" : "突破后沿用已部署机器，保留算力和商店升级。"}</details>
        </div>
      </div>
    </section>
  );
}

function EraPanel() {
  const frontier = createMemo(() => eraFrontier(state())!);
  const index = () => frontier().index;
  const status = () => eraRungStatus(index());
  const unit = () => formatOrd([frontier().term]);
  const [selection, setSelection] = createSignal({ gen: frontier().gen, target: 0 as EraTarget });
  // A bulk order must not transfer to a new, more expensive rung.
  const target = () => selection().gen === frontier().gen ? selection().target : 0;
  const plan = createMemo(() => quoteEraDeployment(state(), target()));
  const alternative = createMemo(() => {
    const current = plan();
    if (!target() || !current || !current.count || current.affordable) return null;
    for (const seconds of [10, 60, 0] as const) {
      if (seconds && seconds <= target()) continue;
      const other = quoteEraDeployment(state(), seconds);
      if (other?.affordable) return { seconds, ...other };
    }
    return null;
  });
  return (
    <section class="panel operations-panel">
      <div class="stage grid-paper era-stage">
        <div class="stage-label">
          <div class="eyebrow">{era().short} 梯级　{pad(index() + 1)} / {era().gens.length}</div>
          <h1>{unit()}</h1>
          <div class="device-count"><Icon name="chip" />生成器 <b>×{status().owned}</b></div>
        </div>
        <MachineTrack count={index() + (status().owned ? 1 : 0)} max={era().gens.length}
          label={"纪元序列第 " + (index() + 1) + " 梯级，共 " + era().gens.length + " 级"} />
      </div>
      <div class="control-room">
        <Meter fill={frontier().fill} unit="首项系数" value={frontier().coefficient}
          target={frontier().threshold} speed={frontier().speed} eta={frontier().eta} />
        <AutoSwitch />
        <Show when={!state().autoDeploy || status().owned > 0}
          fallback={<Funding label="首台生成器" cost={status().cost} />}>
        <details class="era-target" onToggle={e => {
          if (!e.currentTarget.open) setSelection({ gen: frontier().gen, target: 0 });
        }}>
          <summary>按目标用时批量部署</summary>
          <div class="amounts" role="group" aria-label="本梯级目标用时">
            <For each={ERA_TARGETS}>{seconds => (
              <button aria-pressed={target() === seconds}
                onClick={() => setSelection({ gen: frontier().gen, target: seconds })}>
                {seconds ? seconds + " 秒" : "单台"}
              </button>
            )}</For>
          </div>
        </details>
        <div class="deploy-row">
          <button class="primary deploy era-purchase" disabled={!plan()?.affordable} onClick={() => buyEra(index(), target())}>
            <Show when={plan()} fallback="已封顶">{q => (
              <Show when={q().count > 0} fallback={<><Icon name="check" />已满足用时目标</>}>
                <Icon name="chip" />{status().owned ? "加购" : "部署"}生成器{target() ? " ×" + q().count : ""} <span>{formatMoney(q().cost)} 算力</span>
              </Show>
            )}</Show>
          </button>
        </div>
        <div class="deploy-note dim era-plan-note">
          <Show when={plan()}>{q => <>
            <Show when={target()} fallback={<>每台每步加入 {unit()}。</>}>
              剩余系数 {count(q().remaining)} ÷ {count(q().iterations)} 步，向上取整需 {q().needed} 台。
            </Show>
            <Show when={q().count > 0}>
              <Show when={q().affordable} fallback={<>
                <Show when={target()} fallback={<>约 {wait(q().cost)} 后可部署。</>}>
                  还差 {formatMoney(q().cost.sub(state().money))} 算力。
                </Show>
              </>}>
                部署后约 {q().eta} 秒达标。
              </Show>
            </Show>
          </>}</Show>
          <Show when={alternative()}>{other => <button class="text-link plan-alternative"
            onClick={() => setSelection({ gen: frontier().gen, target: other().seconds })}>
            可改选{other().seconds ? other().seconds + " 秒" : "单台"} · {formatMoney(other().cost)} 算力 <Icon name="right" size={14} />
          </button>}</Show>
        </div>
        </Show>
        <div class="theory">
          <div><span>{frontier().gen.wall ? "纪元之墙" : "下一梯级"}</span><Icon name="right" size={16} />
            <strong>{frontier().gen.wall ? era().wallName : formatOrd([era().gens[index() + 1]!.increment(state().alpha, 1)])}</strong></div>
          <p>系数填满自动进入下一梯级。加购本级生成器可以提速。</p>
          <button class="text-link axiom-settings" onClick={openAxiomSettings}>运行策略 <Icon name="chevron" size={14} /></button>
          <Show when={notice()}><div class="practice-notice" role="status">{notice()}</div></Show>
          <Show when={index() > 0}>
            <details><summary>已通过的梯级（{index()}）</summary>
              <For each={era().gens.slice(0, index())}>{(g, i) => <button class="row" disabled={!eraRungStatus(i()).affordable} onClick={() => buyEra(i())}>
                <span>{formatOrd([g.increment(state().alpha, 1)])} ×{eraRungStatus(i()).owned}</span>
                <span class="gold">{formatMoney(eraRungStatus(i()).cost)}</span></button>}</For>
            </details>
          </Show>
        </div>
      </div>
    </section>
  );
}

function RungPreview(props: { rung: Rung }) {
  const r = props.rung;
  const [sample, setSample] = createSignal(0);
  return (
    <div class="rung-preview" id={"preview-" + r.n}>
      <p>{r.what}</p>
      <div class="sample grid-paper">
        <div class="meter-stats"><span>试算读数</span><span>{r.unit} {count(rungArgument(r.n, sample()))}</span></div>
        <output>{r.render(sample())}</output>
        <input type="range" min={0} max={r.threshold} step={1} value={sample()}
          aria-label={"第 " + r.n + " 级试算进度"} aria-valuetext={r.render(sample())}
          onInput={e => setSample(e.currentTarget.valueAsNumber)} />
        <div class="meter-stats"><span>起点</span><span>破级前</span></div>
      </div>
      <p>{r.mutation}</p>
      <div class="meter-stats"><span>首台 {formatMoney(driverCost(r.n, 0))} 算力</span><span>最多 {r.maxDrivers} 台</span></div>
      <div class="meter-stats"><span>每台推进 +{r.rate}/s</span>
        <span class="gold">满载 +{rate(r.rate * r.maxDrivers)}/s</span>
      </div>
    </div>
  );
}

export function LadderStrip(props: { interactive?: boolean }) {
  const [selected, setSelected] = createSignal<number | null>(null);
  return (
    <div class="ladder">
      <For each={CLIMB_RUNGS}>{(r) => {
        const done = () => !climbing() || r.n < state().rung;
        const current = () => climbing() && r.n === state().rung;
        const expanded = () => selected() === r.n;
        const label = () => <>
          <span>{pad(r.n)}</span><span class="ladder-glyph">{r.glyph}</span><span>{r.name}</span>
          <span><Show when={done()}><Icon name="check" size={15} /></Show>
            <Show when={current()}><span class="live-dot" /></Show>
          </span>
        </>;
        return <>
          <Show when={r.n === FINITE_LAST + 1}><div class="ladder-divider">ω　超限序数</div></Show>
          <Show when={props.interactive} fallback={
            <div class="ladder-rung" classList={{ done: done(), current: current() }} aria-current={current() ? "step" : undefined}>{label()}</div>
          }>
            <button class="ladder-rung" classList={{ done: done(), current: current() }} aria-current={current() ? "step" : undefined}
              aria-expanded={expanded()} aria-controls={expanded() ? "preview-" + r.n : undefined}
              onClick={e => {
                setSelected(expanded() ? null : r.n);
                if (expanded()) {
                  e.currentTarget.scrollIntoView?.({ block: "nearest" });
                  document.getElementById("preview-" + r.n)?.scrollIntoView?.({ block: "nearest" });
                }
              }}>
              {label()}<Icon name="chevron" size={15} />
            </button>
            <Show when={expanded()}><RungPreview rung={r} /></Show>
          </Show>
        </>;
      }}</For>
    </div>
  );
}
