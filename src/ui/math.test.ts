import { afterEach, describe, expect, it } from "vitest";
import { render } from "solid-js/web";
import { CHAPTERS, PUZZLES, PUZZLES_PER_CHAPTER } from "../core/game/puzzles";
import { add, fromNumber, mul, OMEGA, ONE } from "../core/ordinal/ordinal";
import { formatOrd } from "../core/ordinal/format";
import OrdinalLab from "./OrdinalLab";
import PuzzleReview from "./PuzzleReview";

function change(select: HTMLSelectElement, index: number) {
  select.value = String(index);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function mount(view: () => ReturnType<typeof OrdinalLab>) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const dispose = render(view, host);
  return () => { dispose(); host.remove(); };
}

afterEach(() => { document.body.innerHTML = ""; });

describe("推演回顾", () => {
  it("distinguishes saved answers from reference routes and leaves a new attempt alone", () => {
    for (const hasAnswer of [true, false]) {
      const moves = [2, 0];
      const run = { selected: 0, solved: [0], moves, lastSolutions: hasAnswer ? { 0: [1, 1, 1] } : undefined };
      const dispose = mount(() => PuzzleReview({ run, lesson: CHAPTERS[0]!.lesson }));
      try {
        document.querySelector<HTMLButtonElement>(".review-toggle")!.click();
        const title = document.querySelector(".review-heading option:checked")?.textContent;
        expect(title).toContain(hasAnswer ? "上次解法" : "参考解法");
        expect(document.querySelector("#review-body li")?.textContent).toBe(hasAnswer ? "1 + 3 = 4" : "1 + 1 = 2");
        expect(run.moves).toEqual([2, 0]);
      } finally { dispose(); }
    }
  });

  it("shows each shortest route distinctly and lets players jump back to their own moves", () => {
    let total = 0;
    PUZZLES.forEach((p, selected) => {
      const paths = p.solutions();
      // Use the last answer to exercise reordering and deduplication.
      const moves = paths.at(-1)!;
      const run = { selected, solved: [selected], moves };
      const lesson = CHAPTERS[Math.floor(selected / PUZZLES_PER_CHAPTER)]!.lesson;
      const dispose = mount(() => PuzzleReview({ run, lesson }));
      try {
        const toggle = document.querySelector<HTMLButtonElement>(".review-toggle")!;
        expect(toggle.textContent).toContain(paths.length + " 种解法");
        toggle.click();
        const select = document.querySelector<HTMLSelectElement>(".review-heading select");
        expect(select?.options.length ?? 1).toBe(paths.length);
        expect(document.querySelector("#review-body p")?.textContent).toBe(lesson);
        const shown = new Set<string>();
        for (let i = paths.length - 1; i >= 0; i--) {
          if (select) change(select, i);
          const steps = Array.from(document.querySelectorAll("#review-body li"), el => el.textContent!);
          expect(steps).toHaveLength(p.limit);
          expect(steps.join(" ")).not.toMatch(/undefined|NaN|null/);
          for (const line of steps) {
            const [left, right] = line.split(" = ");
            if (right) expect(left).not.toBe(right);
          }
          const path = i === 0 ? moves : paths[i - 1]!;
          const view = p.view(path)!;
          if (view.parameters) {
            expect(steps[0]).toContain(p.labels[path[0]!]!);
            expect(steps.at(-1)).toContain("→ (" + view.parameters.target.join(", ") + ")");
          } else expect(steps.at(-1)?.endsWith(p.target)).toBe(true);
          shown.add(steps.join("|"));
        }
        expect(shown.size, p.title).toBe(paths.length);
        expect(run.moves).toEqual(paths.at(-1));
        total += shown.size;
      } finally { dispose(); }
    });
    expect(total).toBe(135);
  });
});

describe("图鉴试算", () => {
  it("uses both operand orders for all 128 sums and products", () => {
    const two = fromNumber(2);
    const values = [ONE, two, fromNumber(3), OMEGA, add(OMEGA, ONE), add(OMEGA, two), mul(OMEGA, two), mul(OMEGA, OMEGA)];
    const dispose = mount(OrdinalLab);
    try {
      const [left, right] = document.querySelectorAll<HTMLSelectElement>(".lab-controls select");
      expect(Array.from(left!.options, option => option.text)).toEqual(values.map(v => formatOrd(v)));
      const operations = document.querySelectorAll<HTMLButtonElement>(".lab-title button");
      for (const [mode, op] of [add, mul].entries()) {
        operations[mode]!.click();
        for (const [i, a] of values.entries()) {
          change(left!, i);
          for (const [j, b] of values.entries()) {
            change(right!, j);
            const results = Array.from(document.querySelectorAll(".lab-results strong"), el => el.textContent);
            expect(results).toEqual([formatOrd(op(a, b)), formatOrd(op(b, a))]);
            const explanation = document.querySelector(".ordinal-lab p")!.textContent!;
            expect(explanation.length).toBeGreaterThan(10);
            expect(explanation.includes("交换后结果不同")).toBe(results[0] !== results[1]);
          }
        }
      }
    } finally { dispose(); }
  });
});
