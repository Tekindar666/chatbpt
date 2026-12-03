import type { CounterResponse } from "../counters/contract";
import type { BlindPickResponse } from "../blind-picks/contract";
import type { BuildResponse } from "../builds/contract";
import { stack } from "../builds/stack";
import type { Locale } from "../i18n/locales";
import { messages } from "../i18n/messages";

type Champion = { english_name: string; display_name: string };

export const championName = (champion: Champion, locale: Locale) => locale === "en"
  ? champion.english_name
  : `${champion.display_name} (${champion.english_name})`;
export const formatCount = (value: number, locale: Locale) => value.toLocaleString(locale);
export const formatPercent = (value: number, locale: Locale) =>
  value.toLocaleString(locale, { maximumFractionDigits: 1 });

const names = (entries: { name: string }[]) => entries.map((entry) => entry.name);
const stacked = (entries: { name: string }[]) => stack(entries)
  .map(({ entry, count }) => count > 1 ? `${count}× ${entry.name}` : entry.name);

export function formatResponse(
  response: CounterResponse | BlindPickResponse | BuildResponse,
  locale: Locale,
): string {
  const t = messages[locale].reply;
  const name = (champion: Champion) => championName(champion, locale);
  const count = (value: number) => formatCount(value, locale);
  const percent = (value: number) => formatPercent(value, locale);
  const sections = [response.message];
  const notes = () => response.limitations.length
    ? [`_${response.limitations.join(t.sentenceSeparator)}_`]
    : [];

  if (response.type === "build_recommendation") {
    const { build, champion, opponent } = response;
    if (build && champion) {
      const { labels, colon, separator, styles, sample, parens } = t.build;
      const row = (label: string, value: string) => `${label}${colon}${value}`;
      const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(separator) || null;
      const advantage = build.lane_advantage === "champion" ? champion
        : build.lane_advantage === "opponent" ? opponent : null;
      const { runes, spells, starter, skill_priority: skills, core, boots } = build;
      const lines = [
        join(
          advantage ? row(labels.advantage, name(advantage)) : null,
          build.play_style ? row(labels.playStyle, styles[build.play_style] ?? build.play_style) : null,
        ),
        runes ? row(labels.runes, `${names(runes.primary).join(" · ")} / ${names(runes.secondary).join(" · ")}`) : null,
        join(
          spells ? row(labels.spells, names(spells.entries).join(" + ")) : null,
          starter ? row(labels.starter, stacked(starter.entries).join(" + ")) : null,
          skills ? row(labels.skills, names(skills.entries).join(" > ")) : null,
        ),
        join(
          core ? row(labels.core, names(core.entries).join(" → ")
            + parens(sample(count(core.games), percent(core.win_rate)))) : null,
          boots ? row(labels.boots, names(boots.entries).join(" + ")) : null,
        ),
        build.tip ? row(labels.tip, build.tip) : null,
      ].filter((line): line is string => line !== null);
      sections.push(lines.map((line) => `- ${line}`).join("\n"));
    }
    return [...sections, ...notes()].join("\n\n");
  }

  if (response.type === "counter_recommendations") {
    const opponent = response.opponent ? name(response.opponent) : "";
    const picks = response.recommendations;
    const pool = picks.filter((pick) => pick.category !== "statistical_counter")
      .map((pick) => t.poolMatchup(name(pick.champion), percent(pick.matchup_win_rate), opponent,
        count(pick.matchup_games), pick.player_games!));
    const counters = picks.filter((pick) => pick.category === "statistical_counter")
      .map((pick) => t.counterItem(name(pick.champion), percent(pick.matchup_win_rate), count(pick.matchup_games)));
    if (pool.length) sections.push(`${t.fromPool}${pool.join(t.poolSeparator)}`);
    if (counters.length) {
      sections.push(`${pool.length ? t.otherCounters : t.counters}${counters.join(t.listSeparator)}`);
    }
    return [...sections, ...notes()].join("\n\n");
  }

  for (const pick of response.recommendations) {
    const category = pick.category === "both" ? t.blindBoth
      : pick.category === "pool_pick" ? t.poolPick : t.accessiblePick;
    const record = pick.personal_record;
    sections.push([
      `### ${name(pick.champion)} · ${category}`,
      `- ${t.laneWinRate(percent(pick.role_win_rate), count(pick.role_games))}`,
      ...(record ? [`- ${t.record(record.wins, record.games, percent(record.win_rate))}`] : []),
      ...(pick.difficulty === null ? [] : [`- ${t.difficulty(pick.difficulty)}`]),
      `- ${pick.reason}`,
      pick.ban
        ? `- ${t.ban(name(pick.ban.champion), name(pick.champion), percent(pick.ban.pick_win_rate), count(pick.ban.matchup_games))} ${pick.ban.reason}`
        : `- ${t.noBan}`,
    ].join("\n"));
  }

  if (response.limitations.length) {
    sections.push([
      `### ${t.limitations}`,
      ...response.limitations.map((line) => `- ${line}`),
    ].join("\n"));
  }
  return sections.join("\n\n");
}
