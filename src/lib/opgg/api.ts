import "server-only";
import { z } from "zod";
import type { Player } from "../analysis/contract";
import { TtlCache } from "./cache";
import { callOpgg } from "./client";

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
