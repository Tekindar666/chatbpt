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

export const allMatchups = (matchups: Matchups) => [...matchups.weak, ...matchups.lane, ...matchups.strong];

/** Each lane-valid champion's win rate INTO the opponent, from the opponent's matchup entries. */
export function matchupsInto(
  opponentId: number,
  entries: Matchup[],
  inLane: (id: number) => boolean,
): Evidence[] {
  const byId = new Map<number, Evidence>();
  for (const entry of entries) {
    if (entry.play <= 0 || entry.id === opponentId || !inLane(entry.id)) continue;
    const seen = byId.get(entry.id);
    if (!seen || entry.play > seen.games) {
      byId.set(entry.id, { id: entry.id, rate: listedRate(entry), games: entry.play });
    }
  }
  return [...byId.values()];
}

const winning = (evidence: Evidence[]) => evidence.filter((entry) => entry.rate > 50);

export function statisticalCounters(evidence: Evidence[], limit = MAX_COUNTER_PICKS): Evidence[] {
  return winning(evidence).sort(byRateThenSample).slice(0, limit);
}

/** Pool champions that win the matchup, most personal games first. */
export function poolPicks(evidence: Evidence[], pool: PoolEntry[], limit = MAX_POOL_PICKS): Evidence[] {
  const games = new Map(pool.map((entry) => [entry.id, entry.games]));
  return winning(evidence)
    .filter((entry) => games.has(entry.id))
    .sort((a, b) => games.get(b.id)! - games.get(a.id)! || byRateThenSample(a, b))
    .slice(0, limit);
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
