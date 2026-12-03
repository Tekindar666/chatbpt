import "server-only";
import { z } from "zod";
import type { Player } from "../analysis/contract";
import type { Locale } from "../i18n/locales";
import { TtlCache } from "./cache";
import { callOpgg } from "./client";
import { spellName } from "./spells";

export type Position = "top" | "jungle" | "mid" | "adc" | "support";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const cache = new TtlCache();

const sample = z.object({ champion_id: z.number().int(), play: z.number(), win: z.number() });
const list = <T extends z.ZodType>(item: T) => z.array(item).nullish().transform((items) => items ?? []);

export type PoolEntry = { id: number; games: number; wins: number };

const profileSchema = z.object({
  data: z.object({
    summoner: z.object({
      ranked_most_champions: z.object({
        my_champion_stats: list(z.object({ id: z.number().int(), play: z.number(), win: z.number() })),
      }).nullish(),
    }),
  }),
});

export function getRankedPool(player: Player, signal?: AbortSignal): Promise<PoolEntry[]> {
  const key = `profile:${player.region}:${player.game_name.toLowerCase()}#${player.tag_line.toLowerCase()}`;
  return cache.get(key, 5 * MINUTE, async () => {
    const raw = await callOpgg("lol_get_summoner_profile", {
      game_name: player.game_name,
      tag_line: player.tag_line,
      region: player.region,
      desired_output_fields: ["data.summoner.ranked_most_champions.my_champion_stats[].{id,play,win}"],
    }, signal);
    const stats = profileSchema.parse(raw).data.summoner.ranked_most_champions?.my_champion_stats ?? [];
    return stats.filter((entry) => entry.play >= 1)
      .map((entry) => ({ id: entry.id, games: entry.play, wins: entry.win }));
  });
}

/** Profile fields the player analysis reads. */
const ANALYSIS_PROFILE_FIELDS = [
  "data.summoner.{game_name,tagline,level}",
  "data.summoner.league_stats[].{game_type,win,lose,is_hot_streak,is_veteran,is_fresh_blood,is_inactive}",
  "data.summoner.league_stats[].tier_info.{tier,division,lp}",
  "data.summoner.current_season_high_tiers.rank_entries[].game_type",
  "data.summoner.current_season_high_tiers.rank_entries[].high_rank_info.{tier,division,lp}",
  "data.summoner.previous_seasons[].season_id",
  "data.summoner.previous_seasons[].tier_info.{tier,division,lp}",
  "data.summoner.lp_histories[].{created_at,elo_point}",
  "data.summoner.lp_histories[].tier_info.{tier,division,lp}",
  "data.summoner.ladder_rank.{rank,total}",
  "data.summoner.ranked_most_champions.{game_type,play,win,lose}",
  "data.summoner.ranked_most_champions.my_champion_stats[].{champion_name,play,win,lose}",
  "data.summoner.ranked_most_champions.my_champion_stats[].basic.{kill,death,assist,kill_participation,op_score}",
];

const summonerSchema = z.object({ data: z.object({ summoner: z.record(z.string(), z.unknown()) }) });

/** The profile slice the player analysis is written from; it goes to the LLM as data. */
export function getProfileDetails(player: Player, signal?: AbortSignal) {
  const key = `details:${player.region}:${player.game_name.toLowerCase()}#${player.tag_line.toLowerCase()}`;
  return cache.get(key, 5 * MINUTE, async () => {
    const raw = await callOpgg("lol_get_summoner_profile", {
      game_name: player.game_name,
      tag_line: player.tag_line,
      region: player.region,
      desired_output_fields: ANALYSIS_PROFILE_FIELDS,
    }, signal);
    return summonerSchema.parse(raw).data.summoner;
  });
}

export type Matchup = { id: number; play: number; win: number };
export type Matchups = { strong: Matchup[]; weak: Matchup[]; lane: Matchup[] };

const analysisSchema = z.object({
  data: z.object({
    strong_counters: list(sample),
    weak_counters: list(sample),
    summary: z.object({
      positions: list(z.object({ name: z.string().nullish(), counters: list(sample) })),
    }).nullish(),
  }),
});

const toMatchup = (entry: z.infer<typeof sample>): Matchup =>
  ({ id: entry.champion_id, play: entry.play, win: entry.win });

/** In every list, `win` counts wins of the analysed champion, not of the listed one. */
export function getMatchups(championKey: string, position: Position, signal?: AbortSignal) {
  return cache.get(`analysis:${championKey}:${position}`, 6 * HOUR, async (): Promise<Matchups> => {
    const raw = await callOpgg("lol_get_champion_analysis", {
      champion: championKey,
      position,
      game_mode: "ranked",
      desired_output_fields: [
        "data.strong_counters[].{champion_id,play,win}",
        "data.weak_counters[].{champion_id,play,win}",
        "data.summary.positions[].name",
        "data.summary.positions[].counters[].{champion_id,play,win}",
      ],
    }, signal);
    const data = analysisSchema.parse(raw).data;
    const lane = data.summary?.positions
      .find((entry) => entry.name?.toLowerCase() === position)?.counters ?? [];
    return {
      strong: data.strong_counters.map(toMatchup),
      weak: data.weak_counters.map(toMatchup),
      lane: lane.map(toMatchup),
    };
  });
}

const guideSchema = z.object({
  data: z.object({ counters: z.array(sample).min(1) }),
});

/** Every lane matchup OP.GG has for the champion (~60); `win` counts the champion's wins. */
export function getLaneMatchups(championKey: string, position: Position, signal?: AbortSignal) {
  return cache.get(`guide:${championKey}:${position}`, 6 * HOUR, async (): Promise<Matchup[]> => {
    const raw = await callOpgg("lol_get_lane_matchup_guide", {
      my_champion: championKey,
      // Required by the tool, but data.counters is the same list for any opponent.
      opponent_champion: championKey === "GAREN" ? "DARIUS" : "GAREN",
      position,
    }, signal);
    return guideSchema.parse(raw).data.counters.map(toMatchup);
  });
}

export type LaneEntry = { name: string; play: number; win: number; isRip: boolean };

const laneSchema = z.object({
  data: z.object({
    positions: z.record(z.string(), list(z.object({
      champion: z.string(),
      play: z.number(),
      win: z.number().nullish(),
      win_rate: z.number(),
      is_rip: z.boolean().nullish(),
    }))),
  }),
});

export function getLaneMeta(position: Position, signal?: AbortSignal) {
  return cache.get(`lane:${position}`, 6 * HOUR, async (): Promise<LaneEntry[]> => {
    const raw = await callOpgg("lol_list_lane_meta_champions", {
      position,
      desired_output_fields: [`data.positions.${position}[].{champion,play,win,win_rate,is_rip}`],
    }, signal);
    return (laneSchema.parse(raw).data.positions[position] ?? []).map((entry) => ({
      name: entry.champion,
      play: entry.play,
      win: entry.win ?? Math.round(entry.win_rate * entry.play),
      isRip: entry.is_rip ?? false,
    }));
  });
}

const detailsSchema = z.object({
  data: z.object({
    champions: list(z.object({
      id: z.number().int(),
      info: z.object({ difficulty: z.number() }),
    })),
  }),
});

export async function getDifficulties(championKeys: string[], signal?: AbortSignal) {
  const batch = championKeys.slice(0, 10);
  const loaded = cache.get(`details:${batch.join(",")}`, 24 * HOUR, async () => {
    const raw = await callOpgg("lol_list_champion_details", {
      champions: batch,
      desired_output_fields: ["data.champions[].{id}", "data.champions[].info.{difficulty}"],
    }, signal);
    return detailsSchema.parse(raw).data.champions;
  });
  return new Map((await loaded).map((champion) => [champion.id, champion.info.difficulty]));
}

const POSITIONS: Position[] = ["top", "jungle", "mid", "adc", "support"];

const roleSchema = z.object({
  data: z.object({
    positions: z.record(z.string(), list(z.object({ champion: z.string(), role_rate: z.number() }))),
  }),
});

/** Each champion's most played lane, keyed by OP.GG's English champion name. */
export function getMainPositions(signal?: AbortSignal) {
  return cache.get("main-positions", 6 * HOUR, async (): Promise<Map<string, Position>> => {
    const raw = await callOpgg("lol_list_lane_meta_champions", {
      position: "all",
      desired_output_fields: POSITIONS.map((position) => `data.positions.${position}[].{champion,role_rate}`),
    }, signal);
    const positions = roleSchema.parse(raw).data.positions;
    const best = new Map<string, { position: Position; rate: number }>();
    for (const position of POSITIONS) {
      for (const entry of positions[position] ?? []) {
        const seen = best.get(entry.champion);
        if (!seen || entry.role_rate > seen.rate) best.set(entry.champion, { position, rate: entry.role_rate });
      }
    }
    return new Map([...best].map(([name, { position }]) => [name, position]));
  });
}

export type BuildEntry = { name: string; id: number | null };
export type BuildOption = { entries: BuildEntry[]; play: number; win: number };
export type RuneOption = BuildOption & { tree: BuildEntry; secondaryTree: BuildEntry; secondary: BuildEntry[] };
export type BuildData = {
  runes: RuneOption[];
  spells: BuildOption[];
  starters: BuildOption[];
  boots: BuildOption[];
  cores: BuildOption[];
  skills: BuildOption[];
  matchup: { advantage: "champion" | "opponent" | null; playStyle: string | null; tip: string | null } | null;
};

const OPGG_LANGS: Record<Locale, string> = { en: "en_US", "zh-CN": "zh_CN" };

/** The matchup guide returns lists; the general analysis returns only the top entry. */
const oneOrMany = <T extends z.ZodType>(item: T) =>
  z.union([z.array(item), item.transform((value) => [value])])
    .nullish()
    .transform((items): z.output<T>[] => items ?? []);

const played = { play: z.number(), win: z.number() };
const ids = z.array(z.number()).nullish().transform((values) => values ?? []);
const id = z.number().nullish().transform((value) => value ?? null);
const itemsEntry = z.object({ ids, ids_names: z.array(z.string()), ...played });

const buildSchema = z.object({
  my_champion: z.string().nullish(),
  opponent_champion: z.string().nullish(),
  data: z.object({
    runes: oneOrMany(z.object({
      primary_page_id: id,
      primary_page_name: z.string(),
      primary_rune_ids: ids,
      primary_rune_names: z.array(z.string()),
      secondary_page_id: id,
      secondary_page_name: z.string(),
      secondary_rune_ids: ids,
      secondary_rune_names: z.array(z.string()),
      ...played,
    })),
    summoner_spells: oneOrMany(z.object({ ids, ids_names: z.array(z.union([z.string(), z.number()])), ...played })),
    starter_items: oneOrMany(itemsEntry),
    boots: oneOrMany(itemsEntry),
    core_items: oneOrMany(itemsEntry),
    skill_masteries: oneOrMany(z.object({ ids: z.array(z.string()), ...played })),
    lane_advantage_champion: z.string().nullish(),
    recommended_play_style: z.string().nullish(),
    opponent_champion_tip: z.string().nullish(),
  }),
});

const GENERAL_BUILD_FIELDS = [
  "data.runes.{primary_page_id,primary_page_name,primary_rune_ids[],primary_rune_names[],"
    + "secondary_page_id,secondary_page_name,secondary_rune_ids[],secondary_rune_names[],play,win}",
  "data.summoner_spells.{ids[],ids_names[],play,win}",
  "data.starter_items.{ids[],ids_names[],play,win}",
  "data.boots.{ids[],ids_names[],play,win}",
  "data.core_items.{ids[],ids_names[],play,win}",
  "data.skill_masteries.{ids[],play,win}",
];

const pair = (names: string[], ids: number[]): BuildEntry[] =>
  names.map((name, index) => ({ name, id: ids[index] ?? null }));

/** Build for the champion in a lane: against the opponent when given, otherwise the general build. */
export function getBuild(
  championKey: string,
  position: Position,
  opponentKey: string | null,
  locale: Locale,
  signal?: AbortSignal,
) {
  const key = `build:${championKey}:${position}:${opponentKey ?? "-"}:${locale}`;
  return cache.get(key, 6 * HOUR, async (): Promise<BuildData> => {
    const lang = OPGG_LANGS[locale];
    const raw = opponentKey
      ? await callOpgg("lol_get_lane_matchup_guide", {
        my_champion: championKey, opponent_champion: opponentKey, position, lang,
      }, signal)
      : await callOpgg("lol_get_champion_analysis", {
        champion: championKey, position, game_mode: "ranked", lang, desired_output_fields: GENERAL_BUILD_FIELDS,
      }, signal);
    const { my_champion: mine, opponent_champion: theirs, data } = buildSchema.parse(raw);
    const items = (entry: z.infer<typeof itemsEntry>) =>
      ({ entries: pair(entry.ids_names, entry.ids), play: entry.play, win: entry.win });
    const advantage = data.lane_advantage_champion;
    return {
      runes: data.runes.map((entry) => ({
        tree: { name: entry.primary_page_name, id: entry.primary_page_id },
        entries: pair(entry.primary_rune_names, entry.primary_rune_ids),
        secondaryTree: { name: entry.secondary_page_name, id: entry.secondary_page_id },
        secondary: pair(entry.secondary_rune_names, entry.secondary_rune_ids),
        play: entry.play, win: entry.win,
      })),
      spells: data.summoner_spells.map((entry) => ({
        entries: entry.ids_names.map((name, index) => typeof name === "number"
          ? { name: spellName(name, locale), id: name }
          : { name, id: entry.ids[index] ?? null }),
        play: entry.play, win: entry.win,
      })),
      starters: data.starter_items.map(items),
      boots: data.boots.map(items),
      cores: data.core_items.map(items),
      skills: data.skill_masteries.map((entry) => ({
        entries: entry.ids.map((name) => ({ name, id: null })), play: entry.play, win: entry.win,
      })),
      matchup: opponentKey ? {
        advantage: advantage && advantage === mine ? "champion" : advantage && advantage === theirs ? "opponent" : null,
        playStyle: data.recommended_play_style ?? null,
        tip: data.opponent_champion_tip ?? null,
      } : null,
    };
  });
}
