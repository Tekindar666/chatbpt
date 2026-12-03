import type { LaneEntry, Matchup, Matchups, PoolEntry } from "../opgg/api";

export const MAX_EASY_DIFFICULTY = 5;

export type Evidence = { id: number; rate: number; games: number };

const round2 = (value: number) => Math.round(value * 100) / 100;

const byRateThenSample = (a: Evidence, b: Evidence) =>
  b.rate - a.rate || b.games - a.games || a.id - b.id;

const best = (items: Evidence[]) => [...items].sort(byRateThenSample)[0] ?? null;

/** Rate of the champion listed in a matchup entry, against the analysed champion. */
const listedRate = (entry: Matchup) => round2(100 * (entry.play - entry.win) / entry.play);
/** Rate of the analysed champion against the listed champion. */
const analysedRate = (entry: Matchup) => round2(100 * entry.win / entry.play);

const allEntries = (matchups: Matchups) => [...matchups.strong, ...matchups.weak, ...matchups.lane];

export function statisticalCounter(opponentId: number, opponent: Matchups): Evidence | null {
  return best(opponent.weak
    .filter((entry) => entry.play > 0 && entry.id !== opponentId)
    .map((entry) => ({ id: entry.id, rate: listedRate(entry), games: entry.play })));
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

export function bestPoolMatchup(evidence: (Evidence | null)[]) {
  return best(evidence.filter((item): item is Evidence => item !== null));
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
