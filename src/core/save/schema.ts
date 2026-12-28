/* Versioned save schema. v0 is the legacy prototype format (natural-number
 * position); v1 is the CNF-era format; v2 introduced the era chain; v3 adds
 * the operation ladder (phase + rung + progress + drivers) in front of it.
 * See migrations. */
import { fromJSON, type JSONOrd } from "../ordinal/serialize";
import { bn, type BigNum } from "../bignum";
import { OrdinalError } from "../ordinal/ordinal";
import type { Practice } from "../game/practice";
import { RELAY_CAP, RELAY_OPTIONS, type Relay } from "../game/relay";

export const SAVE_VERSION = 3 as const;

export interface SaveDataV1 {
  version: 1;
  /** player position as a wire-format CNF ordinal */
  alpha: JSONOrd;
  /** spendable currency, Decimal string */
  money: string;
  /** money generator counts per tier */
  gens: number[];
  /** cofinal (alpha) generator counts per tier */
  alphaGens: number[];
  clickLevel: number;
  transcends: number;
  axiom: string | null;
  /** epoch ms of last save */
  lastSeen: number;
}

export interface SaveDataV2 {
  version: 2;
  alpha: JSONOrd;
  money: string;
  gens: number[];
  era: number;
  eraGens: number[];
  clickLevel: number;
  transcends: number;
  axiom: string | null;
  lastSeen: number;
}

export interface SaveDataV3 {
  version: typeof SAVE_VERSION;
  /** player position as a wire-format ordinal (any head) */
  alpha: JSONOrd;
  /** spendable currency, Decimal string */
  money: string;
  /** money generator counts per tier */
  gens: number[];
  /** index into the era chain (0 = the climb, 1 = ψ, 2 = ℵ …) */
  era: number;
  /** counts of the current era's generators, by rung */
  eraGens: number[];
  clickLevel: number;
  transcends: number;
  axiom: string | null;
  /** epoch ms of last save */
  lastSeen: number;
  /** "climb" = the operation ladder; "era" = the era chain */
  phase: "climb" | "era";
  /** 1-based rung on the operation ladder */
  rung: number;
  /** progress accumulated on the current rung */
  rungProgress: number;
  /** machines deployed on the current rung (retuned across mutations) */
  drivers: number;
  /** Additive v3 fields. Older saves default to the current chapter and manual play. */
  practice?: Practice;
  relay?: Relay;
  pulseTicks?: number;
  autoDeploy?: boolean;
  autoInvest?: boolean;
  pendingAxiom?: boolean;
  sequenceCarry?: number;
}

/** The current save format. */
export type SaveData = SaveDataV3;

function expectObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new OrdinalError("save: expected object");
  }
  return raw as Record<string, unknown>;
}

function validateCommon(o: Record<string, unknown>): {
  money: string;
  gens: number[];
  clickLevel: number;
  transcends: number;
  axiom: string | null;
  lastSeen: number;
} {
  const money = expectString(o.money);
  let parsed: BigNum;
  try {
    parsed = bn(money);
  } catch {
    throw new OrdinalError("save: money unparseable");
  }
  if (!Number.isFinite(parsed.m) || !Number.isFinite(parsed.e) || parsed.lt(0)) {
    throw new OrdinalError("save: invalid money");
  }
  fromJSON(o.alpha); // validate structure
  return {
    money,
    gens: expectNumberArray(o.gens),
    clickLevel: expectNonNegativeInt(o.clickLevel),
    transcends: expectNonNegativeInt(o.transcends),
    axiom: o.axiom === null ? null : expectString(o.axiom),
    lastSeen: expectNonNegativeInt(o.lastSeen),
  };
}

function validatePractice(raw: unknown): Practice {
  const data = expectObject(raw);
  const book: Practice = {
    selected: expectNonNegativeInt(data.selected),
    solved: expectNumberArray(data.solved),
    moves: expectNumberArray(data.moves),
  };
  // Review history is optional. A damaged route must not cost the player a save.
  if (data.lastSolutions && typeof data.lastSolutions === "object" && !Array.isArray(data.lastSolutions)) {
    const paths = expectObject(data.lastSolutions);
    for (const i of book.solved) {
      const route = paths[i];
      if (Array.isArray(route) && route.every(v => Number.isSafeInteger(v) && v >= 0)) {
        (book.lastSolutions ??= {})[i] = [...route];
      }
    }
  }
  return book;
}

function validateRelay(raw: unknown): Relay {
  const data = expectObject(raw);
  const round = expectNonNegativeInt(data.round);
  const answer = data.answer === null ? null : expectNonNegativeInt(data.answer);
  const streak = expectNonNegativeInt(data.streak);
  const best = expectNonNegativeInt(data.best);
  const charge = expectNonNegativeInt(data.charge);
  if ((answer !== null && answer >= RELAY_OPTIONS) || charge > RELAY_CAP || streak > best ||
      best > round + (answer === null ? 0 : 1) || round >= Number.MAX_SAFE_INTEGER) {
    throw new OrdinalError("save: invalid relay");
  }
  return { round, answer, streak, best, charge };
}

export function validateV3(raw: unknown): SaveDataV3 {
  const o = expectObject(raw);
  if (o.version !== SAVE_VERSION) throw new OrdinalError("save: wrong version");
  const phase = o.phase;
  if (phase !== "climb" && phase !== "era") throw new OrdinalError("save: bad phase");
  for (const flag of [o.autoDeploy, o.autoInvest, o.pendingAxiom]) {
    if (flag !== undefined && typeof flag !== "boolean") throw new OrdinalError("save: bad flag");
  }
  return {
    version: SAVE_VERSION,
    alpha: o.alpha as JSONOrd,
    ...validateCommon(o),
    era: expectNonNegativeInt(o.era),
    eraGens: expectNumberArray(o.eraGens),
    phase,
    rung: expectNonNegativeInt(o.rung),
    rungProgress: expectNonNegativeNumber(o.rungProgress),
    drivers: expectNonNegativeInt(o.drivers),
    ...(o.pulseTicks !== undefined && { pulseTicks: expectNonNegativeInt(o.pulseTicks) }),
    ...(typeof o.autoInvest === "boolean" && { autoInvest: o.autoInvest }),
    ...(o.relay !== undefined && { relay: validateRelay(o.relay) }),
    ...(o.practice !== undefined && { practice: validatePractice(o.practice) }),
    ...(typeof o.autoDeploy === "boolean" && { autoDeploy: o.autoDeploy }),
    ...(typeof o.pendingAxiom === "boolean" && { pendingAxiom: o.pendingAxiom }),
    ...(o.sequenceCarry !== undefined && { sequenceCarry: expectNonNegativeInt(o.sequenceCarry) }),
  };
}

/** Strict validation of legacy v2 payloads (used by the migration chain). */
export function validateV2(raw: unknown): SaveDataV2 {
  const o = expectObject(raw);
  if (o.version !== 2) throw new OrdinalError("save: wrong version");
  return {
    version: 2,
    alpha: o.alpha as JSONOrd,
    ...validateCommon(o),
    era: expectNonNegativeInt(o.era),
    eraGens: expectNumberArray(o.eraGens),
  };
}

/** Strict validation of legacy v1 payloads (used by the migration chain). */
export function validateV1(raw: unknown): SaveDataV1 {
  const o = expectObject(raw);
  if (o.version !== 1) throw new OrdinalError("save: wrong version");
  return {
    version: 1,
    alpha: o.alpha as JSONOrd,
    ...validateCommon(o),
    alphaGens: expectNumberArray(o.alphaGens),
  };
}

function expectString(v: unknown): string {
  if (typeof v !== "string") throw new OrdinalError("save: expected string");
  return v;
}

function expectNonNegativeInt(v: unknown): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) {
    throw new OrdinalError("save: expected non-negative integer");
  }
  return v;
}

function expectNonNegativeNumber(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) {
    throw new OrdinalError("save: expected non-negative number");
  }
  return v;
}

function expectNumberArray(v: unknown): number[] {
  if (!Array.isArray(v)) throw new OrdinalError("save: expected array");
  return v.map((x) => expectNonNegativeInt(x));
}
