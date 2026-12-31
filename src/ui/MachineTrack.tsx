import { createMemo, createUniqueId, For, Show } from "solid-js";

// Gerono's lemniscate. A half-step offset keeps the two crossings clear.
const point = (t: number) => [160 + 130 * Math.sin(t), 75 - 49 * Math.sin(2 * t)] as const;
const path = Array.from({ length: 181 }, (_, i) => {
  const [x, y] = point(i * Math.PI / 90);
  return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
}).join("") + "Z";

// The focus view traces a narrow family of curves around the same machine
// locations. Geometry stays constant across ticks, even in long idle runs.
const strands = [-1, -.63, -.32, .32, .63, 1].map(k => Array.from({ length: 181 }, (_, i) => {
  const t = i * Math.PI / 90;
  const [x, y] = point(t);
  const spread = k * (7 + 3 * Math.cos(4 * t));
  return (i ? "L" : "M") + (x + spread * Math.sin(3 * t)).toFixed(1) + " " +
    (y + spread * Math.sin(2 * t + .36)).toFixed(1);
}).join("") + "Z");

export default function MachineTrack(props: { count: number; max: number; label: string; expanded?: boolean }) {
  const id = "orbit-" + createUniqueId();
  const nodes = createMemo(() => Array.from({ length: props.max }, (_, i) =>
    point((i + 0.5) * 2 * Math.PI / props.max)));
  return (
    <svg class="track" viewBox="0 0 320 150" role="img" aria-label={props.label}>
      <defs>
        <linearGradient id={id}>
          <stop offset="0" stop-color="var(--amber)" />
          <stop offset=".37" stop-color="var(--accent)" />
          <stop offset=".64" stop-color="var(--accent)" />
          <stop offset="1" stop-color="var(--sky)" />
        </linearGradient>
      </defs>
      <path class="axis" d="M160 5V145M4 75H316M312 72L316 75L312 78M157 9L160 5L163 9" />
      <path class="ticks" d="M10 75H310M160 15V135" />
      <Show when={props.expanded}>
        <g class="calibration">
          <circle cx="80" cy="75" r="61" pathLength="120" />
          <circle cx="240" cy="75" r="61" pathLength="120" />
        </g>
        <g class="strands" stroke={"url(#" + id + ")"}>
          <For each={strands}>{d => <path d={d} />}</For>
        </g>
      </Show>
      <path class="orbit-glow" d={path} />
      <path class="orbit" d={path} stroke={"url(#" + id + ")"} />
      <Show when={props.count > 0}><path class="pulse" d={path} pathLength="100" /></Show>
      <For each={nodes()}>{([x, y], i) => (
        <g class="node" classList={{ lit: i() < props.count }} transform={`translate(${x} ${y})`}>
          <circle r="7" /><circle r="3.5" />
        </g>
      )}</For>
    </svg>
  );
}
