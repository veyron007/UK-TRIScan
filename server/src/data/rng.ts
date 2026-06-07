/**
 * rng.ts — Deterministic seeded pseudo-random number generator.
 * ------------------------------------------------------------------
 * UK-TRIScan must produce an IDENTICAL synthetic dataset on every server
 * boot (CONTRACT.md §2). We therefore never touch Math.random()/Date.now()
 * anywhere on the data-generation path. Instead the whole dataset is derived
 * from a single fixed seed (0x53475354 — the ASCII bytes of "SGST").
 *
 * Algorithm: mulberry32 — a tiny, fast, well-distributed 32-bit PRNG. It is
 * not cryptographically secure (irrelevant here: this is synthetic demo data),
 * but it is fully deterministic and portable across Node versions.
 */

/** The fixed master seed: ASCII for 'S','G','S','T' = 0x53 0x47 0x53 0x54. */
export const MASTER_SEED = 0x53475354;

/** A small deterministic RNG with the helpers our generators need. */
export interface Rng {
  /** Raw float in [0, 1). */
  nextFloat(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Uniformly pick one element of a non-empty array. */
  pick<T>(arr: readonly T[]): T;
  /** Weighted pick: items[i] chosen with probability weights[i] / sum(weights). */
  weighted<T>(items: readonly T[], weights: readonly number[]): T;
  /** Fisher–Yates shuffle returning a NEW array (does not mutate input). */
  shuffle<T>(arr: readonly T[]): T[];
  /** Coin flip true with probability p (default 0.5). */
  bool(p?: number): boolean;
  /** Money value in [min, max] rounded down to the nearest `step` rupees. */
  money(min: number, max: number, step?: number): number;
}

/**
 * Construct a fresh deterministic RNG. Threading ONE instance through the
 * whole generator keeps the output stable; spawning sub-RNGs with derived
 * seeds (makeRng(MASTER_SEED ^ tag)) is also stable and lets independent
 * sections evolve without disturbing each other.
 */
export function makeRng(seed: number = MASTER_SEED): Rng {
  // mulberry32 internal state — coerced to a uint32.
  let a = seed >>> 0;

  const nextFloat = (): number => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => {
    if (max < min) [min, max] = [max, min];
    return min + Math.floor(nextFloat() * (max - min + 1));
  };

  const pick = <T,>(arr: readonly T[]): T => {
    if (arr.length === 0) throw new Error('rng.pick: empty array');
    return arr[int(0, arr.length - 1)];
  };

  const weighted = <T,>(items: readonly T[], weights: readonly number[]): T => {
    if (items.length === 0) throw new Error('rng.weighted: empty array');
    if (items.length !== weights.length) {
      throw new Error('rng.weighted: items/weights length mismatch');
    }
    let total = 0;
    for (const w of weights) total += Math.max(0, w);
    if (total <= 0) return items[0];
    let r = nextFloat() * total;
    for (let i = 0; i < items.length; i++) {
      r -= Math.max(0, weights[i]);
      if (r < 0) return items[i];
    }
    return items[items.length - 1];
  };

  const shuffle = <T,>(arr: readonly T[]): T[] => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const bool = (p = 0.5): boolean => nextFloat() < p;

  const money = (min: number, max: number, step = 1): number => {
    const raw = min + nextFloat() * (max - min);
    if (step <= 1) return Math.round(raw);
    return Math.floor(raw / step) * step;
  };

  return { nextFloat, int, pick, weighted, shuffle, bool, money };
}
