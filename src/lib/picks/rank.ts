import { MAX_COUNTER_PICKS, MAX_POOL_PICKS } from "../counters/contract";
import type { LaneEntry, Matchup, Matchups, PoolEntry } from "../opgg/api";

export const MAX_EASY_DIFFICULTY = 5;

export type Evidence = { id: number; rate: number; games: number };

const round2 = (value: number) => Math.round(value * 100) / 100;

const byRateThenSample = (a: Evidence, b: Evidence) =>
  b.rate - a.rate || b.games - a.games || a.id - b.id;

/** Rate of the champion listed in a matchup entry, against the analysed champion. */
const listedRate = (entry: Matchup) => round2(100 * (entry.play - entry.win) / entry.play);
/** Rate of the analysed champion against the listed champion. */
const analysedRate = (entry: Matchup) => round2(100 * entry.win / entry.play);

const allEntries = (matchups: Matchups) => [...matchups.strong, ...matchups.weak, ...matchups.lane];

/** Lane-valid champions from OP.GG's two counter lists that beat the opponent, best first. */
export function statisticalCounters(
  opponentId: number,
  opponent: Matchups,
  inLane: (id: number) => boolean,
  limit = MAX_COUNTER_PICKS,
): Evidence[] {
  const byId = new Map<number, Evidence>();
  for (const entry of [...opponent.weak, ...opponent.lane]) {
    if (entry.play <= 0 || entry.id === opponentId || !inLane(entry.id)) continue;
    const seen = byId.get(entry.id);
    if (!seen || entry.play > seen.games) {
      byId.set(entry.id, { id: entry.id, rate: listedRate(entry), games: entry.play });
    }
  }
  return [...byId.values()].filter((entry) => entry.rate > 50).sort(byRateThenSample).slice(0, limit);
}

/** Counters the player has played, most personal games first. */
export function familiarCounters(counters: Evidence[], pool: PoolEntry[], limit = MAX_POOL_PICKS): number[] {
  const games = new Map(pool.map((entry) => [entry.id, entry.games]));
  return counters
    .filter((counter) => games.has(counter.id))
    .sort((a, b) => games.get(b.id)! - games.get(a.id)! || byRateThenSample(a, b))
    .slice(0, limit)
    .map((counter) => counter.id);
}

export function poolMatchup(
  championId: number,
  opponentId: number,
  opponent: Matchups | null,
  own: Matchups | null,
): Evidence | null {
  const fromOpponent = opponent && allEntries(opponent)
    .find((entry) => entry.id === championId && entry.play > 0);
  if (fromOpponent) {
    return { id: championId, rate: listedRate(fromOpponent), games: fromOpponent.play };
  }
  const fromOwn = own && allEntries(own).find((entry) => entry.id === opponentId && entry.play > 0);
  return fromOwn ? { id: championId, rate: analysedRate(fromOwn), games: fromOwn.play } : null;
}

export function bestPoolMatchups(evidence: (Evidence | null)[], limit = MAX_POOL_PICKS): Evidence[] {
  return evidence.filter((item): item is Evidence => item !== null).sort(byRateThenSample).slice(0, limit);
}

export type RankedLaneEntry = { id: number; rate: number; games: number };

export function rankLane(entries: LaneEntry[], idForName: (name: string) => number | undefined) {
  return entries.flatMap((entry): RankedLaneEntry[] => {
    const id = idForName(entry.name);
    return id === undefined || entry.play <= 0
      ? []
      : [{ id, rate: round2(100 * entry.win / entry.play), games: entry.play }];
  }).sort(byRateThenSample);
}

export function blindPoolPick(pool: PoolEntry[], laneIds: Set<number>) {
  return pool
    .filter((entry) => laneIds.has(entry.id) && entry.games > 0)
    .map((entry) => ({ ...entry, rate: entry.wins / entry.games }))
    .sort((a, b) => b.rate - a.rate || b.games - a.games || a.id - b.id)[0] ?? null;
}

export type AccessibleResult =
  | { status: "found"; pick: RankedLaneEntry; difficulty: number }
  | { status: "needs"; ids: number[] }
  | { status: "none" };

/** Walks the lane list in rank order; asks for the next unknown difficulties when needed. */
export function accessiblePick(ranked: RankedLaneEntry[], difficulties: Map<number, number>,
  batchSize = 10): AccessibleResult {
  for (let i = 0; i < ranked.length; i++) {
    const difficulty = difficulties.get(ranked[i].id);
    if (difficulty === undefined) {
      return { status: "needs", ids: ranked.slice(i, i + batchSize).map((entry) => entry.id) };
    }
    if (difficulty <= MAX_EASY_DIFFICULTY) return { status: "found", pick: ranked[i], difficulty };
  }
  return { status: "none" };
}

export function chooseBan(pickId: number, matchups: Matchups): Evidence | null {
  return matchups.weak
    .filter((entry) => entry.play > 0 && entry.id !== pickId)
    .map((entry) => ({ id: entry.id, rate: analysedRate(entry), games: entry.play }))
    .filter((entry) => entry.rate < 50)
    .sort((a, b) => a.rate - b.rate || b.games - a.games || a.id - b.id)[0] ?? null;
}
