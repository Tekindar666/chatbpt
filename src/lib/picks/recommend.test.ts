import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { AgentRequest } from "../agent/contract";
import type { BlindPickResponse } from "../blind-picks/contract";
import { parseCatalog } from "../champions/catalog";
import type { BuildResponse } from "../builds/contract";
import type { CounterResponse } from "../counters/contract";
import type { Locale } from "../i18n/locales";
import type { IconSet } from "../ddragon/icons";
import type { Intent } from "../intent/parse";
import type { BuildData, Matchup, Matchups } from "../opgg/api";
import { recommend, type RecommendDeps } from "./recommend";

const catalog = parseCatalog(readFileSync(".agents/skills/chinese-champion-aliases/SKILL.md", "utf8"));
const player = { game_name: "Tekindar666", tag_line: "8848", region: "NA" as const };
const none: Matchups = { strong: [], weak: [], lane: [] };

const MORDE = 82, AATROX = 266, ANIVIA = 34, SINGED = 27, JAYCE = 126, GAREN = 86, DARIUS = 122,
  TEEMO = 17, WUKONG = 62, KENNEN = 85, OLAF = 2;

const e = (name: string, id: number | null = null) => ({ name, id });
const buildData = (matchup: boolean): BuildData => ({
  runes: [{ tree: e("Precision", 8000), entries: [e("Conqueror", 8010)], secondaryTree: e("Resolve", 8400),
    secondary: [e("Bone Plating", 8473)], play: 900, win: 470 }],
  spells: [{ entries: [e("Flash", 4), e("Ignite", 14)], play: 1800, win: 900 }],
  starters: [],
  boots: [{ entries: [e("Plated Steelcaps", 3047)], play: 1900, win: 980 }],
  cores: [{ entries: [e("Eclipse", 6692), e("Sundered Sky", 6610), e("Death's Dance", 6333)], play: 119, win: 68 }],
  skills: [{ entries: [e("Q"), e("E"), e("W")], play: 1700, win: 950 }],
  matchup: matchup ? { advantage: "champion", playStyle: "aggressive", tip: "Respect Olaf's R." } : null,
});

function deps(overrides: Partial<RecommendDeps> = {}): RecommendDeps {
  const matchups: Record<string, Matchups> = {
    MORDEKAISER: { ...none, weak: [{ id: SINGED, play: 1078, win: 501 }, { id: ANIVIA, play: 320, win: 146 }] },
    AATROX: { ...none, strong: [{ id: MORDE, play: 1000, win: 530 }] },
    JAYCE: none,
    GAREN: { ...none, weak: [{ id: KENNEN, play: 900, win: 416 }] },
    WUKONG: { ...none, weak: [{ id: GAREN, play: 500, win: 260 }] },
  };
  const laneMatchups: Record<string, Matchup[]> = {
    MORDEKAISER: [
      { id: SINGED, play: 1078, win: 501 }, { id: ANIVIA, play: 320, win: 146 },
      { id: AATROX, play: 1000, win: 470 }, { id: WUKONG, play: 800, win: 392 },
      { id: JAYCE, play: 900, win: 500 }, { id: GAREN, play: 2000, win: 1000 },
      { id: TEEMO, play: 500, win: 240 },
    ],
  };
  return {
    getRankedPool: vi.fn(async () => [
      { id: AATROX, games: 5, wins: 3 }, { id: JAYCE, games: 6, wins: 1 }, { id: WUKONG, games: 6, wins: 5 },
    ]),
    getMatchups: vi.fn(async (key: string) => matchups[key] ?? none),
    getLaneMatchups: vi.fn(async (key: string) => laneMatchups[key] ?? []),
    getLaneMeta: vi.fn(async () => [
      { name: "Teemo", play: 1000, win: 530, isRip: false },
      { name: "Garen", play: 2000, win: 1040, isRip: false },
      { name: "Darius", play: 2000, win: 1000, isRip: false },
      { name: "Wukong", play: 800, win: 400, isRip: false },
      { name: "Singed", play: 1000, win: 490, isRip: false },
      { name: "Jayce", play: 1000, win: 480, isRip: false },
    ]),
    getDifficulties: vi.fn(async () => new Map([[TEEMO, 6], [GAREN, 5], [DARIUS, 2], [WUKONG, 5]])),
    getMainPositions: vi.fn(async () => new Map([["Aatrox", "top" as const], ["Sylas", "mid" as const]])),
    getBuild: vi.fn(async (_key: string, _position: string, opponentKey: string | null) => buildData(opponentKey !== null)),
    getIcons: vi.fn(async (): Promise<IconSet> => ({
      version: "16.23.1", items: new Set([6692]), spells: new Map(), runes: new Map(),
      champions: new Map([[AATROX, "Aatrox.png"], [OLAF, "Olaf.png"]]),
    })),
    parseIntent: vi.fn(async (): Promise<Intent> => ({ mode: "other", championId: null, opponentId: null, position: null })),
    ...overrides,
  };
}

const ask = (content: string, extra: Partial<AgentRequest> = {}): AgentRequest =>
  ({ messages: [{ role: "user", content }], player, locale: "en", ...extra });

describe("counter recommendations", () => {
  const picks = (response: unknown) => (response as CounterResponse).recommendations
    .map((pick) => [pick.champion.english_name, pick.category]);

  it("puts winning pool champions first, then lane counters, from one matchup list", async () => {
    const d = deps();
    const { response, timings } = await recommend(ask("how to beat mordekaiser top"), d, catalog);
    const counter = response as CounterResponse;

    expect(timings.llm).toBe(false);
    expect(d.parseIntent).not.toHaveBeenCalled();
    expect(d.getMatchups).not.toHaveBeenCalled();
    expect(counter.status).toBe("ok");
    expect(counter.recommendations.map((pick) => [pick.champion.english_name, pick.category, pick.matchup_win_rate]))
      .toEqual([["Wukong", "both", 51], ["Singed", "statistical_counter", 53.53], ["Teemo", "statistical_counter", 52]]);
    expect(counter.recommendations[0].player_games).toBe(6);
  });

  it("still gives counters without a Riot ID", async () => {
    const d = deps();
    const { response } = await recommend(ask("counter mordekaiser top", { player: undefined }), d, catalog);
    expect(d.getRankedPool).not.toHaveBeenCalled();
    expect(picks(response)).toEqual([
      ["Singed", "statistical_counter"], ["Teemo", "statistical_counter"], ["Wukong", "statistical_counter"],
    ]);
    expect(response.limitations[0]).toMatch(/No Riot ID/);
  });

  it("skips pool champions that lose the matchup and points to blind picks", async () => {
    const d = deps({ getRankedPool: vi.fn(async () => [{ id: AATROX, games: 5, wins: 3 }, { id: JAYCE, games: 6, wins: 1 }]) });
    const { response } = await recommend(ask("counter mordekaiser top"), d, catalog);
    expect(picks(response).map(([, category]) => category)).not.toContain("pool_pick");
    expect(response.limitations).toContain(
      "None of your top champions win the matchup against Mordekaiser. For a comfort pick, ask for a top blind pick.",
    );
  });

  it("skips the lane check, and says so, when the lane list fails", async () => {
    const d = deps({ getLaneMeta: vi.fn(async () => { throw new Error("down"); }) });
    const { response } = await recommend(ask("counter mordekaiser top"), d, catalog);
    expect(picks(response)).toEqual([
      ["Wukong", "pool_pick"], ["Aatrox", "both"],
      ["Anivia", "statistical_counter"], ["Singed", "statistical_counter"], ["Teemo", "statistical_counter"],
    ]);
    expect(response.limitations).toContain("OP.GG's top champion list couldn't be loaded, so picks weren't checked against it.");
  });

  it("falls back to OP.GG's top matchups when the full list fails", async () => {
    const d = deps({ getLaneMatchups: vi.fn(async () => { throw new Error("down"); }) });
    const { response } = await recommend(ask("counter mordekaiser top"), d, catalog);
    expect(picks(response)).toEqual([["Singed", "statistical_counter"]]);
    expect(response.limitations).toContain(
      "Only OP.GG's top matchups against Mordekaiser could be loaded, so some champions may be missing.",
    );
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
      getLaneMatchups: vi.fn(async () => { throw new Error("down"); }),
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

describe("build recommendations", () => {
  const buildIntent = (intent: Partial<Intent>) => vi.fn(async (): Promise<Intent> =>
    ({ mode: "build", championId: AATROX, opponentId: OLAF, position: "top", ...intent }));
  const buildFor = async (intent: Partial<Intent>, overrides: Partial<RecommendDeps> = {}, locale: Locale = "en") => {
    const d = deps({ parseIntent: buildIntent(intent), ...overrides });
    const { response } = await recommend(ask("我选剑魔，出装呢？", { locale }), d, catalog);
    return { d, build: response as BuildResponse };
  };

  it("returns the matchup build against the opponent", async () => {
    const { d, build } = await buildFor({});
    expect(d.getBuild).toHaveBeenCalledWith("AATROX", "top", "OLAF", "en", undefined);
    expect(d.getMainPositions).not.toHaveBeenCalled();
    expect(build).toMatchObject({
      status: "ok", champion: { id: AATROX }, opponent: { id: OLAF }, position: "top",
      message: "Aatrox build against Olaf in top:",
      build: { core: { games: 119 }, lane_advantage: "champion", tip: "Respect Olaf's R." },
    });
  });

  it("attaches Data Dragon icons and portraits when available", async () => {
    const { build } = await buildFor({});
    const cdn = "https://ddragon.leagueoflegends.com/cdn/16.23.1/img";
    expect(build.build?.portraits).toEqual({ champion: `${cdn}/champion/Aatrox.png`, opponent: `${cdn}/champion/Olaf.png` });
    expect(build.build?.core?.entries.map((entry) => entry.icon)).toEqual([`${cdn}/item/6692.png`, null, null]);
  });

  it("still answers, without icons, when Data Dragon is down", async () => {
    const { build } = await buildFor({}, { getIcons: vi.fn(async () => { throw new Error("down"); }) });
    expect(build.status).toBe("ok");
    expect(build.build?.portraits).toEqual({ champion: null, opponent: null });
    expect(build.build?.core?.entries.every((entry) => entry.icon === null)).toBe(true);
  });

  it("drops OP.GG's English-only tip from Chinese replies", async () => {
    const { build } = await buildFor({}, {}, "zh-CN");
    expect(build.build?.tip).toBeNull();
    expect(build.build?.play_style).toBe("aggressive");
  });

  it("falls back to the general build in the champion's main lane", async () => {
    const { d, build } = await buildFor({ opponentId: null, position: null });
    expect(d.getBuild).toHaveBeenCalledWith("AATROX", "top", null, "en", undefined);
    expect(build).toMatchObject({ status: "ok", opponent: null, position: "top", message: "Aatrox build for top:" });
    expect(build.limitations).toEqual(expect.arrayContaining([
      "Showing top, Aatrox's most played lane. Say so if you play another lane.",
      "This is the general build, not specific to a matchup.",
    ]));
  });

  it("uses the general build, and says so, when the matchup build fails", async () => {
    const getBuild = vi.fn(async (_key: string, _position: string, opponentKey: string | null) => {
      if (opponentKey) throw new Error("down");
      return buildData(false);
    });
    const { build } = await buildFor({}, { getBuild });
    expect(build).toMatchObject({ status: "ok", opponent: null, build: { lane_advantage: null } });
    expect(build.limitations).toContain("The build against Olaf couldn't be loaded, so this is the general build.");
  });

  it("asks which champion when the LLM can't tell", async () => {
    const { d, build } = await buildFor({ championId: null });
    expect(build).toMatchObject({ status: "needs_clarification", message: "Which champion are you playing?", build: null });
    expect(d.getBuild).not.toHaveBeenCalled();
  });

  it("asks for the lane when the main lane is unknown", async () => {
    const { build } = await buildFor({ position: null }, { getMainPositions: vi.fn(async () => new Map()) });
    expect(build).toMatchObject({ status: "needs_clarification", message: "Which lane are you playing?" });
  });

  it("returns insufficient data when OP.GG has no build", async () => {
    const { build } = await buildFor({}, { getBuild: vi.fn(async () => { throw new Error("down"); }) });
    expect(build).toMatchObject({ status: "insufficient_data", build: null });
  });
});

describe("LLM fallback", () => {
  it("is used only when the message can't be parsed, and failures become a helpful reply", async () => {
    const d = deps({
      parseIntent: vi.fn(async (): Promise<Intent> => ({ mode: "counter", championId: null, opponentId: MORDE, position: "top" })),
    });
    const { response, timings } = await recommend(ask("the metal guy keeps beating me up top?? 蒙多打剑魔"), d, catalog);
    expect(timings.llm).toBe(true);
    expect(response.status).toBe("ok");

    const broken = deps({ parseIntent: vi.fn(async () => { throw new Error("timeout"); }) });
    const { response: fallback } = await recommend(ask("hello"), broken, catalog);
    expect(fallback.message).toMatch(/I can recommend counter picks/);
  });
});
