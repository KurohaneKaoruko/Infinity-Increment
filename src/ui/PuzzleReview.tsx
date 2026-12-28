import { createMemo, createSignal, For, Show } from "solid-js";
import type { Practice } from "../core/game/practice";
import { PUZZLES, type Puzzle } from "../core/game/puzzles";
import Icon from "./Icon";

const pair = (values: readonly number[]) => "(" + values.join(", ") + ")";

/** Do not expand hyperoperations. Replay the two parameters instead. */
function describeSteps(puzzle: Puzzle, moves: readonly number[]) {
  const states = Array.from({ length: moves.length + 1 }, (_, n) => puzzle.view(moves.slice(0, n))!);
  return moves.map((move, i) => {
    const op = puzzle.labels[move]!;
    const before = states[i]!;
    const after = states[i + 1]!;
    if (before.parameters && after.parameters) {
      return { label: op, expression: pair(before.parameters.current), result: pair(after.parameters.current), arrow: true };
    }
    const x = before.trail.at(-1)!;
    const operand = /[+·^]/.test(x) ? "(" + x + ")" : x;
    const substitute = (label: string) => label.includes("x") ? label.replaceAll("x", operand)
      : (label.startsWith("+ ") ? x : operand) + " " + label;
    const expression = substitute(op);
    const result = after.trail.at(-1)!;
    // A power tower can already be in normal form. Show what changed instead of A = A.
    if (expression === result) return { label: op, expression: x, result, arrow: true };
    // At x = ω both “+ ω” and “ω + x” read ω + ω. Keep the buttons distinguishable.
    const ambiguous = puzzle.labels.some((other, j) => j !== move && substitute(other) === expression);
    return { label: ambiguous ? op : undefined, expression, result, arrow: false };
  });
}

/** A previously cleared puzzle can be reviewed without replaying it. */
export default function PuzzleReview(props: { run: Practice; lesson: string }) {
  const { selected, moves } = props.run;
  const puzzle = PUZZLES[selected]!;
  const current = puzzle.view(moves)?.solved;
  const own = current ? moves : props.run.lastSolutions?.[selected];
  const firstTitle = current ? "你的解法" : own ? "上次解法" : "参考解法";
  const [expanded, setExpanded] = createSignal(false);
  const [index, setIndex] = createSignal(0);
  const solutions = puzzle.solutions();
  const paths = own ? [own, ...solutions.filter(path =>
    path.length !== own.length || path.some((move, i) => own[i] !== move))] : solutions;
  const steps = createMemo(() => describeSteps(puzzle, paths[index()]!));
  const parameters = !!puzzle.view([])?.parameters;
  return <section class="solution-review">
    <button class="review-toggle" aria-expanded={expanded()} aria-controls={expanded() ? "review-body" : undefined}
      onClick={() => {
        setExpanded(!expanded());
        if (expanded()) document.getElementById("review-body")?.scrollIntoView?.({ block: "nearest" });
      }}>
      <Icon name="book" />解题回顾<span class="dim">{paths.length} 种解法</span><Icon name="chevron" size={14} />
    </button>
    <Show when={expanded()}>
      <div id="review-body">
        <div class="review-heading">
          <Show when={paths.length > 1} fallback={<strong>{firstTitle}</strong>}>
            <select aria-label="选择解法" value={index()} onChange={e => setIndex(Number(e.currentTarget.value))}>
              <For each={paths}>{(_, i) => <option value={i()}>
                {i() ? "解法" : firstTitle} {i() + 1}/{paths.length}
              </option>}</For>
            </select>
            <button onClick={() => setIndex((index() + 1) % paths.length)}>
              {index() + 1 === paths.length ? (own ? "看我的解法" : "回第一种") : "换一种解法"}<Icon name="right" size={14} />
            </button>
          </Show>
        </div>
        <Show when={parameters}><div class="review-parameters dim">参数 (k, n) · 箭头个数与右参数</div></Show>
        <ol aria-live="polite" classList={{ "pair-steps": parameters }}>
          <For each={steps()}>{step => <li>
            <Show when={step.label}><span class="review-op">{step.label}</span>{" "}</Show>
            <span>{step.expression}</span>{step.arrow ? " → " : " = "}<b>{step.result}</b>
          </li>}</For>
        </ol>
        <p class="dim">{props.lesson}</p>
      </div>
    </Show>
  </section>;
}
