import { describe, expect, it } from "vitest";
import type { Matchups } from "../opgg/api";
import {
  accessiblePick, bestPoolMatchups, blindPoolPick, chooseBan, familiarCounters, poolMatchup, rankLane,
  statisticalCounters,
} from "./rank";

const MORDE = 82;
const none: Matchups = { strong: [], weak: [], lane: [] };

describe("counter ranking", () => {
  const morde: Matchups = {
    strong: [{ id: 420, play: 2173, win: 1209 }],
    weak: [
      { id: 27, play: 1078, win: 501 },
      { id: 34, play: 320, win: 146 },
      { id: 127, play: 211, win: 98 },
    ],
    lane: [],
  };

  const anyLane = () => true;

  it("ranks counters by win rate INTO the opponent", () => {
    expect(statisticalCounters(MORDE, morde, anyLane)).toEqual([
      { id: 34, rate: 54.38, games: 320 },
      { id: 127, rate: 53.55, games: 211 },
      { id: 27, rate: 53.53, games: 1078 },
    ]);
  });

  it("merges both counter lists, keeps lane champions that beat the opponent, and caps at 4", () => {
    const both: Matchups = {
      strong: [{ id: 420, play: 2173, win: 1000 }],
      weak: [{ id: 1, play: 1000, win: 400 }, { id: 2, play: 1000, win: 450 }, { id: 3, play: 1000, win: 460 }],
      lane: [
        { id: 1, play: 1000, win: 400 }, { id: 4, play: 1000, win: 470 }, { id: 5, play: 1000, win: 480 },
        { id: 6, play: 1000, win: 600 }, { id: 266, play: 1000, win: 300 },
      ],
    };
    expect(statisticalCounters(MORDE, both, (id) => id !== 266).map((entry) => entry.id))
      .toEqual([1, 2, 3, 4]);
    expect(statisticalCounters(MORDE, both, (id) => id !== 266, 10).map((entry) => entry.id))
      .toEqual([1, 2, 3, 4, 5]);
  });

  it("breaks rate ties by larger sample, then lower id", () => {
    const tied: Matchups = { ...none, weak: [
      { id: 9, play: 100, win: 40 }, { id: 8, play: 200, win: 80 }, { id: 7, play: 200, win: 80 },
    ] };
    expect(statisticalCounters(MORDE, tied, anyLane).map((entry) => entry.id)).toEqual([7, 8, 9]);
  });

  it("prefers the counters the player has played most", () => {
    const counters = [
      { id: 1, rate: 55, games: 100 }, { id: 2, rate: 54, games: 100 }, { id: 3, rate: 53, games: 100 },
    ];
    const pool = [{ id: 3, games: 40, wins: 20 }, { id: 1, games: 5, wins: 3 }, { id: 2, games: 12, wins: 6 }];
    expect(familiarCounters(counters, pool)).toEqual([3, 2]);
    expect(familiarCounters(counters, [{ id: 99, games: 50, wins: 30 }])).toEqual([]);
  });

  it("reads a pool champion from either side of the matchup", () => {
    expect(poolMatchup(420, MORDE, morde, null)).toEqual({ id: 420, rate: 44.36, games: 2173 });
    const aatrox: Matchups = { ...none, strong: [{ id: MORDE, play: 1000, win: 530 }] };
    expect(poolMatchup(266, MORDE, morde, aatrox)).toEqual({ id: 266, rate: 53, games: 1000 });
    expect(poolMatchup(266, MORDE, morde, none)).toBeNull();
  });

  it("keeps the best two pool matchups even below 50%", () => {
    expect(bestPoolMatchups([
      null, { id: 1, rate: 44, games: 10 }, { id: 2, rate: 47, games: 5 }, { id: 3, rate: 40, games: 9 },
    ])).toEqual([{ id: 2, rate: 47, games: 5 }, { id: 1, rate: 44, games: 10 }]);
    expect(bestPoolMatchups([null])).toEqual([]);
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
