import type { GameState } from "./state";
import { CLIMB_LENGTH } from "./ops";
import { CHAPTERS, PUZZLES, PUZZLES_PER_CHAPTER } from "./puzzles";

export const REWARD_SECONDS = 30;
export const SPEED_BONUS_PERCENT = 1;

export interface Practice {
  /** Unique indices in PUZZLES, persisted across eras. */
  solved: number[];
  selected: number;
  moves: number[];
  /** Last completed route for each puzzle. Never used to grant a clear. */
  lastSolutions?: Record<number, number[]>;
}

type Location = Pick<GameState, "phase" | "rung" | "era">;

export function currentChapter(s: Location): number {
  return s.phase === "climb" ? s.rung - 1 : Math.min(CHAPTERS.length, CLIMB_LENGTH + s.era) - 1;
}

export function unlockedCount(s: Location): number {
  return (currentChapter(s) + 1) * PUZZLES_PER_CHAPTER;
}

export function initialPractice(s: Location): Practice {
  return { solved: [], selected: currentChapter(s) * PUZZLES_PER_CHAPTER, moves: [] };
}

export function restorePractice(s: Location, saved?: Practice): Practice {
  if (!saved) return initialPractice(s);
  const unlocked = (index: number) => index >= 0 && index < unlockedCount(s);
  const solved = [...new Set(saved.solved.filter(unlocked))];
  const selected = unlocked(saved.selected) ? saved.selected : initialPractice(s).selected;
  const view = PUZZLES[selected]!.view(saved.moves);
  const valid = selected === saved.selected && view && (!view.solved || solved.includes(selected));
  const result: Practice = { selected, solved, moves: valid ? [...saved.moves] : [] };
  // Old saves may still have the current solution in moves. Keep it on switching.
  for (const i of solved) {
    const path = i === selected && valid && view.solved ? saved.moves : saved.lastSolutions?.[i];
    if (!path || !PUZZLES[i]!.view(path)?.solved) continue;
    (result.lastSolutions ??= {})[i] = [...path];
  }
  return result;
}

export function copyPractice(book: Practice): Practice {
  const copy: Practice = { selected: book.selected, solved: [...book.solved], moves: [...book.moves] };
  if (book.lastSolutions) {
    copy.lastSolutions = Object.fromEntries(Object.entries(book.lastSolutions).map(([i, path]) => [i, [...path]]));
  }
  return copy;
}

export function speedMult(s: GameState): number {
  return 1 + s.practice.solved.length * SPEED_BONUS_PERCENT / 100;
}

export function selectPuzzle(s: GameState, index: number): GameState {
  if (!Number.isInteger(index) || index < 0 || index >= unlockedCount(s)) return s;
  return { ...s, practice: { ...s.practice, selected: index, moves: [] } };
}

/** On a new chapter, never discard a player's unfinished calculation. */
export function openChapter(prev: GameState, next: GameState): void {
  if (currentChapter(prev) === currentChapter(next)) return;
  const { selected, moves } = prev.practice;
  if (moves.length && !PUZZLES[selected]!.view(moves)?.solved) return;
  next.practice = { ...prev.practice, selected: currentChapter(next) * PUZZLES_PER_CHAPTER, moves: [] };
}

export function nextUnsolved(s: GameState): number | null {
  const count = unlockedCount(s);
  for (let step = 1; step <= count; step++) {
    const idx = (s.practice.selected + step) % count;
    if (!s.practice.solved.includes(idx)) return idx;
  }
  return null;
}

export function undoMove(s: GameState): GameState {
  if (!s.practice.moves.length) return s;
  return { ...s, practice: { ...s.practice, moves: s.practice.moves.slice(0, -1) } };
}
