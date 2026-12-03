import type { BuildResponse } from "../builds/contract";
import type { Catalog } from "../champions/catalog";
import { findByName } from "../champions/catalog";
import type { BuildData, BuildOption, Position } from "../opgg/api";

const round2 = (value: number) => Math.round(value * 100) / 100;

/** The most played option; ties go to the higher win rate. */
export function mostPlayed<T extends BuildOption>(options: T[]): T | null {
  return options
    .filter((option) => option.play > 0 && option.names.length > 0)
    .sort((a, b) => b.play - a.play || b.win / b.play - a.win / a.play)[0] ?? null;
}

const sample = (option: BuildOption) =>
  ({ games: option.play, win_rate: round2(100 * option.win / option.play) });

const summarize = (option: BuildOption | null) =>
  option ? { names: option.names, ...sample(option) } : null;

export function selectBuild(data: BuildData, includeTip: boolean): NonNullable<BuildResponse["build"]> {
  const runes = mostPlayed(data.runes.filter((page) => page.secondary.length > 0));
  return {
    runes: runes ? {
      primary_tree: runes.primaryTree, primary: runes.names,
      secondary_tree: runes.secondaryTree, secondary: runes.secondary,
      ...sample(runes),
    } : null,
    spells: summarize(mostPlayed(data.spells)),
    starter: summarize(mostPlayed(data.starters)),
    boots: summarize(mostPlayed(data.boots)),
    core: summarize(mostPlayed(data.cores)),
    skill_priority: summarize(mostPlayed(data.skills)),
    lane_advantage: data.matchup?.advantage ?? null,
    play_style: data.matchup?.playStyle ?? null,
    tip: includeTip ? data.matchup?.tip ?? null : null,
  };
}

export function mainPosition(positions: Map<string, Position>, championId: number, catalog: Catalog) {
  for (const [name, position] of positions) {
    if (findByName(catalog, name)?.id === championId) return position;
  }
  return null;
}
