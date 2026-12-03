import type { CounterResponse } from "../counters/contract";
import type { BlindPickResponse } from "../blind-picks/contract";
import type { BuildResponse } from "../builds/contract";
import type { Locale } from "../i18n/locales";
import { messages } from "../i18n/messages";

type Champion = { english_name: string; display_name: string };

export function formatResponse(
  response: CounterResponse | BlindPickResponse | BuildResponse,
  locale: Locale,
): string {
  const t = messages[locale].reply;
  const name = (champion: Champion) => locale === "en"
    ? champion.english_name
    : `${champion.display_name} (${champion.english_name})`;
  const count = (value: number) => value.toLocaleString(locale);
  const percent = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
  const sections = [response.message];
  const notes = () => response.limitations.length
    ? [`_${response.limitations.join(t.sentenceSeparator)}_`]
    : [];

  if (response.type === "build_recommendation") {
    const { build, champion, opponent } = response;
    if (build && champion) {
      const b = t.build;
      const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(b.separator) || null;
      const stack = (names: string[]) => {
        const copies = new Map<string, number>();
        for (const item of names) copies.set(item, (copies.get(item) ?? 0) + 1);
        return [...copies].map(([item, n]) => n > 1 ? `${n}× ${item}` : item).join(" + ");
      };
      const advantage = build.lane_advantage === "champion" ? champion
        : build.lane_advantage === "opponent" ? opponent : null;
      const { runes, spells, starter, skill_priority: skills, core, boots } = build;
      const lines = [
        join(
          advantage ? b.advantage(name(advantage)) : null,
          build.play_style ? b.playStyle(b.styles[build.play_style] ?? build.play_style) : null,
        ),
        runes ? b.runes(runes.primary.join(" · "), runes.secondary.join(" · ")) : null,
        join(
          spells ? b.spells(spells.names.join(" + ")) : null,
          starter ? b.starter(stack(starter.names)) : null,
          skills ? b.skills(skills.names.join(" > ")) : null,
        ),
        join(
          core ? b.core(core.names.join(" → "), count(core.games), percent(core.win_rate)) : null,
          boots ? b.boots(boots.names.join(" + ")) : null,
        ),
        build.tip ? b.tip(build.tip) : null,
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
