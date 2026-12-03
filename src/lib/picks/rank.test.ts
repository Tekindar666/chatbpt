import { describe, expect, it } from "vitest";
import type { Matchups } from "../opgg/api";
import {
  accessiblePick, blindPoolPick, chooseBan, matchupsInto, poolPicks, rankLane, statisticalCounters,
} from "./rank";

const OLAF = 2;
const none: Matchups = { strong: [], weak: [], lane: [] };

describe("counter ranking", () => {
  const anyLane = () => true;
  const olaf = [
    { id: 8, play: 345, win: 153 },
    { id: 10, play: 969, win: 444 },
    { id: 517, play: 261, win: 152 },
    { id: 266, play: 2071, win: 1007 },
    { id: 62, play: 347, win: 167 },
    { id: 897, play: 2018, win: 1029 },
  ];
  const evidence = matchupsInto(OLAF, olaf, anyLane);

  it("reads each champion's win rate INTO the opponent", () => {
    expect(evidence.find((entry) => entry.id === 8)).toEqual({ id: 8, rate: 55.65, games: 345 });
    expect(evidence.find((entry) => entry.id === 517)).toEqual({ id: 517, rate: 41.76, games: 261 });
  });

  it("drops the opponent, off-lane champions, and empty samples, and keeps the larger duplicate", () => {
    const entries = [
      { id: OLAF, play: 500, win: 250 }, { id: 4, play: 0, win: 0 },
      { id: 1, play: 100, win: 40 }, { id: 1, play: 300, win: 150 }, { id: 3, play: 100, win: 40 },
    ];
    expect(matchupsInto(OLAF, entries, (id) => id !== 3)).toEqual([{ id: 1, rate: 50, games: 300 }]);
  });

  it("ranks counters by win rate, keeps only winners, and caps at 4", () => {
    expect(statisticalCounters(evidence).map((entry) => entry.id)).toEqual([8, 10, 62, 266]);
    expect(statisticalCounters(evidence, 10).map((entry) => entry.id)).toEqual([8, 10, 62, 266]);
  });

  it("breaks rate ties by larger sample, then lower id", () => {
    const tied = [{ id: 9, rate: 60, games: 100 }, { id: 8, rate: 60, games: 200 }, { id: 7, rate: 60, games: 200 }];
    expect(statisticalCounters(tied).map((entry) => entry.id)).toEqual([7, 8, 9]);
  });

  it("picks pool champions that win the matchup, most personal games first", () => {
    const pool = [
      { id: 517, games: 16, wins: 10 }, { id: 897, games: 9, wins: 4 },
      { id: 62, games: 6, wins: 5 }, { id: 266, games: 5, wins: 3 }, { id: 8, games: 2, wins: 1 },
    ];
    expect(poolPicks(evidence, pool).map((entry) => entry.id)).toEqual([62, 266]);
    expect(poolPicks(evidence, [{ id: 517, games: 16, wins: 10 }])).toEqual([]);
  });
});

describe("blind-pick ranking", () => {
  const ids: Record<string, number> = { Garen: 86, Darius: 122, Teemo: 17 };
  const lane = rankLane([
    { name: "Darius", play: 1000, win: 510, isRip: false },
    { name: "Garen", play: 2000, win: 1020, isRip: false },
    { name: "Teemo", play: 500, win: 260, isRip: false },
    { name: "Unknown", play: 9, win: 9, isRip: false },
  ], (name) => ids[name]);

  it("ranks the lane by role win rate, then sample size", () => {
    expect(lane.map((entry) => entry.id)).toEqual([17, 86, 122]);
  });

  it("ranks the pool by personal win rate, so 1-0 beats 60-40", () => {
    const pool = [{ id: 86, games: 100, wins: 60 }, { id: 122, games: 1, wins: 1 }, { id: 1, games: 5, wins: 5 }];
    expect(blindPoolPick(pool, new Set([86, 122]))?.id).toBe(122);
    expect(blindPoolPick(pool, new Set([999]))).toBeNull();
  });

  it("walks the list for the first difficulty <= 5, asking for unknowns in order", () => {
    expect(accessiblePick(lane, new Map(), 2)).toEqual({ status: "needs", ids: [17, 86] });
    expect(accessiblePick(lane, new Map([[17, 6], [86, 5]]))).toMatchObject({
      status: "found", pick: { id: 86 }, difficulty: 5,
    });
    expect(accessiblePick(lane, new Map([[17, 6], [86, 7], [122, 8]]))).toEqual({ status: "none" });
  });

  it("bans the lowest pick win rate below 50%, or nothing", () => {
    const garen: Matchups = { ...none, weak: [
      { id: 85, play: 900, win: 416 }, { id: 17, play: 3000, win: 1300 }, { id: 2, play: 50, win: 30 },
    ] };
    expect(chooseBan(86, garen)).toEqual({ id: 17, rate: 43.33, games: 3000 });
    expect(chooseBan(86, { ...none, weak: [{ id: 2, play: 50, win: 30 }] })).toBeNull();
  });
});
