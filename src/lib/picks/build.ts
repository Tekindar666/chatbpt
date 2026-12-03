import type { BuildResponse } from "../builds/contract";
import type { Catalog } from "../champions/catalog";
import { findByName } from "../champions/catalog";
import type { IconResolver } from "../ddragon/icons";
import type { BuildData, BuildEntry, BuildOption, Position } from "../opgg/api";

type Build = NonNullable<BuildResponse["build"]>;

const round2 = (value: number) => Math.round(value * 100) / 100;

/** The most played option; ties go to the higher win rate. */
export function mostPlayed<T extends BuildOption>(options: T[]): T | null {
  return options
    .filter((option) => option.play > 0 && option.entries.length > 0)
    .sort((a, b) => b.play - a.play || b.win / b.play - a.win / a.play)[0] ?? null;
}

const sample = (option: BuildOption) =>
  ({ games: option.play, win_rate: round2(100 * option.win / option.play) });

export function selectBuild(
  data: BuildData,
  icons: IconResolver,
  options: { includeTip: boolean },
): Omit<Build, "portraits"> {
  const withIcons = (entries: BuildEntry[], icon: (id: number | null) => string | null) =>
    entries.map((entry) => ({ name: entry.name, icon: icon(entry.id) }));
  const pick = (choices: BuildOption[], icon: (id: number | null) => string | null) => {
    const best = mostPlayed(choices);
    return best ? { entries: withIcons(best.entries, icon), ...sample(best) } : null;
  };
  const runes = mostPlayed(data.runes.filter((page) => page.secondary.length > 0));
  return {
    runes: runes ? {
      primary_tree: { name: runes.tree.name, icon: icons.rune(runes.tree.id) },
      primary: withIcons(runes.entries, icons.rune),
      secondary_tree: { name: runes.secondaryTree.name, icon: icons.rune(runes.secondaryTree.id) },
      secondary: withIcons(runes.secondary, icons.rune),
      ...sample(runes),
    } : null,
    spells: pick(data.spells, icons.spell),
    starter: pick(data.starters, icons.item),
    boots: pick(data.boots, icons.item),
    core: pick(data.cores, icons.item),
    skill_priority: pick(data.skills, () => null),
    lane_advantage: data.matchup?.advantage ?? null,
    play_style: data.matchup?.playStyle ?? null,
    tip: options.includeTip ? data.matchup?.tip ?? null : null,
  };
}

export function mainPosition(positions: Map<string, Position>, championId: number, catalog: Catalog) {
  for (const [name, position] of positions) {
    if (findByName(catalog, name)?.id === championId) return position;
  }
  return null;
}
