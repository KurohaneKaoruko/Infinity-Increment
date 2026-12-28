import { describe, expect, it } from "vitest";
import { CHAPTERS, PUZZLES } from "./puzzles";

describe("推演题册", () => {
  it("has three puzzles for every operation and each era family", () => {
    expect(CHAPTERS).toHaveLength(16);
    expect(PUZZLES).toHaveLength(48);
    expect(new Set(PUZZLES.map((p) => p.title)).size).toBe(PUZZLES.length);
  });

  for (const p of PUZZLES) {
    it(p.title + " has an exact shortest path and safe alternatives", () => {
      const path = p.solve([]);
      expect(path, p.title).not.toBeNull();
      expect(path!.length, path!.map((i) => p.labels[i]).join(",")).toBe(p.limit);
      const view = p.view(path!)!;
      expect(view.solved).toBe(true);
      expect(view.trail.at(-1)).toBe(p.target);
      expect(p.view([...path!, 0])).toBeNull();
      for (let i = 1; i < path!.length; i++) {
        const partial = path!.slice(0, i);
        const rest = p.solve(partial)!;
        expect(p.view([...partial, ...rest])?.solved).toBe(true);
      }
      const answers: string[] = [];
      function walk(steps: number[]) {
        const v = p.view(steps)!;
        if (v.solved) answers.push(steps.join(","));
        v.available.forEach((enabled, i) => {
          if (enabled) walk([...steps, i]);
        });
      }
      walk([]);
      const paths = p.solutions();
      expect(paths[0]).toEqual(path);
      expect(paths.map(p => p.join(",")).sort()).toEqual(answers.sort());
    });
  }
});
