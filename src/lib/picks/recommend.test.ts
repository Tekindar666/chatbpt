import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { AgentRequest } from "../agent/contract";
import type { BlindPickResponse } from "../blind-picks/contract";
import { parseCatalog } from "../champions/catalog";
import type { CounterResponse } from "../counters/contract";
import type { Matchups } from "../opgg/api";
import { recommend, type RecommendDeps } from "./recommend";

const catalog = parseCatalog(readFileSync(".agents/skills/chinese-champion-aliases/SKILL.md", "utf8"));
const player = { game_name: "Tekindar666", tag_line: "8848", region: "NA" as const };
const none: Matchups = { strong: [], weak: [], lane: [] };

const MORDE = 82, AATROX = 266, ANIVIA = 34, SINGED = 27, JAYCE = 126, GAREN = 86, DARIUS = 122,
  TEEMO = 17, WUKONG = 62, KENNEN = 85;

function deps(overrides: Partial<RecommendDeps> = {}): RecommendDeps {
  const matchups: Record<string, Matchups> = {
    MORDEKAISER: { ...none, weak: [{ id: SINGED, play: 1078, win: 501 }, { id: ANIVIA, play: 320, win: 146 }] },
    AATROX: { ...none, strong: [{ id: MORDE, play: 1000, win: 530 }] },
    JAYCE: none,
    GAREN: { ...none, weak: [{ id: KENNEN, play: 900, win: 416 }] },
    WUKONG: { ...none, weak: [{ id: GAREN, play: 500, win: 260 }] },
  };
  return {
    getRankedPool: vi.fn(async () => [
      { id: AATROX, games: 5, wins: 3 }, { id: JAYCE, games: 6, wins: 1 }, { id: WUKONG, games: 6, wins: 5 },
    ]),
    getMatchups: vi.fn(async (key: string) => matchups[key] ?? none),
    getLaneMeta: vi.fn(async () => [
      { name: "Teemo", play: 1000, win: 530, isRip: false },
      { name: "Garen", play: 2000, win: 1040, isRip: false },
      { name: "Darius", play: 2000, win: 1000, isRip: false },
      { name: "Wukong", play: 800, win: 400, isRip: false },
    ]),
    getDifficulties: vi.fn(async () => new Map([[TEEMO, 6], [GAREN, 5], [DARIUS, 2], [WUKONG, 5]])),
    parseIntent: vi.fn(async () => ({ mode: "other" as const, opponentId: null, position: null })),
    ...overrides,
  };
}

const ask = (content: string, extra: Partial<AgentRequest> = {}): AgentRequest =>
  ({ messages: [{ role: "user", content }], player, locale: "en", ...extra });

describe("counter recommendations", () => {
  it("combines the statistical counter with the best pool matchup without an LLM", async () => {
    const d = deps();
    const { response, timings } = await recommend(ask("how to beat mordekaiser top"), d, catalog);
    const counter = response as CounterResponse;

    expect(timings.llm).toBe(false);
    expect(d.parseIntent).not.toHaveBeenCalled();
    expect(counter.status).toBe("ok");
    expect(counter.recommendations.map((pick) => [pick.champion.english_name, pick.category, pick.matchup_win_rate]))
      .toEqual([["Anivia", "statistical_counter", 54.38], ["Aatrox", "pool_pick", 53]]);
    expect(counter.recommendations[1].player_games).toBe(5);
    expect(counter.limitations).toContain("OP.GG had matchup data against Mordekaiser for 1 of your 3 pool champions.");
  });

  it("still gives the statistical counter without a Riot ID", async () => {
    const d = deps();
    const { response } = await recommend(ask("counter mordekaiser top", { player: undefined }), d, catalog);
    expect(d.getRankedPool).not.toHaveBeenCalled();
    expect((response as CounterResponse).recommendations.map((pick) => pick.category)).toEqual(["statistical_counter"]);
    expect(response.limitations[0]).toMatch(/No Riot ID/);
  });

  it("asks for the lane, keeping the resolved opponent", async () => {
    const { response } = await recommend(ask("铁男怎么打", { locale: "zh-CN" }), deps(), catalog);
    expect(response).toMatchObject({
      status: "needs_clarification", message: "你打哪条路？",
      opponent: { id: MORDE, display_name: "莫德凯撒" },
    });
  });

  it("returns insufficient data when OP.GG fails", async () => {
    const failing = deps({
      getMatchups: vi.fn(async () => { throw new Error("down"); }),
      getRankedPool: vi.fn(async () => { throw new Error("down"); }),
    });
    const { response } = await recommend(ask("counter mordekaiser top"), failing, catalog);
    expect(response.status).toBe("insufficient_data");
    expect(response.limitations).toEqual(expect.arrayContaining([
      "OP.GG matchup data for Mordekaiser couldn't be loaded.",
      "Your OP.GG profile couldn't be loaded, so there is no pick from your pool.",
    ]));
  });
});

describe("blind-pick recommendations", () => {
  it("returns a pool pick and an accessible pick, each with a ban", async () => {
    const { response } = await recommend(ask("top lane blind pick"), deps(), catalog);
    const blind = response as BlindPickResponse;
    expect(blind.status).toBe("ok");
    expect(blind.recommendations.map((pick) => [pick.champion.english_name, pick.category, pick.difficulty]))
      .toEqual([["Wukong", "pool_pick", 5], ["Garen", "accessible_pick", 5]]);
    expect(blind.recommendations[0].personal_record).toEqual({ games: 6, wins: 5, win_rate: 83.33 });
    expect(blind.recommendations[1].ban).toMatchObject({ champion: { id: KENNEN }, pick_win_rate: 46.22 });
    expect(blind.recommendations[0].ban).toBeNull();
    expect(blind.limitations).toContain("No counter OP.GG returned beats Wukong in this lane, so no ban is suggested.");
  });

  it("merges the categories when one champion wins both", async () => {
    const d = deps({ getRankedPool: vi.fn(async () => [{ id: GAREN, games: 3, wins: 3 }]) });
    const { response } = await recommend(ask("top blind"), d, catalog);
    expect((response as BlindPickResponse).recommendations.map((pick) => pick.category)).toEqual(["both"]);
  });
});

describe("LLM fallback", () => {
  it("is used only when the message can't be parsed, and failures become a helpful reply", async () => {
    const d = deps({
      parseIntent: vi.fn(async () => ({ mode: "counter" as const, opponentId: MORDE, position: "top" as const })),
    });
    const { response, timings } = await recommend(ask("the metal guy keeps beating me up top?? 蒙多打剑魔"), d, catalog);
    expect(timings.llm).toBe(true);
    expect(response.status).toBe("ok");

    const broken = deps({ parseIntent: vi.fn(async () => { throw new Error("timeout"); }) });
    const { response: fallback } = await recommend(ask("hello"), broken, catalog);
    expect(fallback.message).toMatch(/I can recommend counter picks/);
  });
});
