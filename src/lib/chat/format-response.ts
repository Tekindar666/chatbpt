import type { CounterResponse } from "../counters/contract";
import type { BlindPickResponse } from "../blind-picks/contract";
import type { Locale } from "../i18n/locales";
import { messages } from "../i18n/messages";

type Champion = { english_name: string; display_name: string };

export function formatResponse(
  response: CounterResponse | BlindPickResponse,
  locale: Locale,
): string {
  const t = messages[locale].reply;
  const name = (champion: Champion) => locale === "en"
    ? champion.english_name
    : `${champion.display_name} (${champion.english_name})`;
  const count = (value: number) => value.toLocaleString(locale);
  const percent = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
  const sections = [response.message];

  if (response.type === "counter_recommendations") {
    const opponent = response.opponent ? name(response.opponent) : "";
    const picks = response.recommendations;
    const counters = picks.filter((pick) => pick.category !== "pool_pick")
      .map((pick) => t.counterItem(name(pick.champion), percent(pick.matchup_win_rate), count(pick.matchup_games)));
    const pool = picks.filter((pick) => pick.category !== "statistical_counter")
      .map((pick) => pick.category === "both"
        ? t.poolCounter(name(pick.champion), pick.player_games!)
        : t.poolMatchup(name(pick.champion), percent(pick.matchup_win_rate), opponent,
          count(pick.matchup_games), pick.player_games!, pick.assessment === "unfavorable"));
    if (counters.length) sections.push(`${t.counters}${counters.join(t.listSeparator)}`);
    if (pool.length) sections.push(`${t.fromPool}${pool.join(t.poolSeparator)}`);
    if (response.limitations.length) sections.push(`_${response.limitations.join(t.sentenceSeparator)}_`);
    return sections.join("\n\n");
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
