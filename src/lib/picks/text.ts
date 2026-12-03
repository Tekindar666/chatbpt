import type { Locale } from "../i18n/locales";
import type { Position } from "../opgg/api";

const en = {
  lanes: { top: "top", jungle: "jungle", mid: "mid", adc: "bot (ADC)", support: "support" } as Record<Position, string>,
  ask: {
    lane: "Which lane are you playing?",
    champion: "Which champion are you playing?",
    opponent: "Which champion are you facing?",
    other: "I can recommend counter picks against an enemy champion, or blind picks for your lane. Try \"How do I counter Mordekaiser top?\" or \"Top lane blind pick?\".",
  },
  message: {
    counter: (opponent: string, lane: string) => `Picks against ${opponent} in ${lane}:`,
    blind: (lane: string) => `Blind picks for ${lane}:`,
    build: (champion: string, opponent: string | null, lane: string) =>
      opponent ? `${champion} build against ${opponent} in ${lane}:` : `${champion} build for ${lane}:`,
    insufficient: "Not enough OP.GG data to recommend a pick right now.",
  },
  reason: {
    statisticalCounter: (opponent: string, lane: string) =>
      `One of the highest win rates against ${opponent} among OP.GG's ${lane} champions.`,
    poolPick: (opponent: string, games: number) =>
      `Wins the matchup against ${opponent}, and you have ${games} ranked ${games === 1 ? "game" : "games"} on it.`,
    blindPool: (lane: string, wins: number, games: number) =>
      `Your best personal win rate (${wins}/${games}) among champions in OP.GG's ${lane} list.`,
    smallSample: "Small sample.",
    accessible: (lane: string, max: number) =>
      `Highest ${lane} win rate among listed champions with OP.GG difficulty ${max} or lower.`,
    ban: (pick: string) => `Lowest ${pick} win rate among the counters OP.GG returned for it.`,
  },
  limit: {
    noPlayer: "No Riot ID was given, so there is no pick from your pool. Save one on the Profile page.",
    profileFailed: "Your OP.GG profile couldn't be loaded, so there is no pick from your pool.",
    emptyPool: "No ranked champions were found in your OP.GG profile.",
    noPoolWinners: (opponent: string, lane: string) =>
      `None of your ${lane} champions win the matchup against ${opponent}. For a comfort pick, ask for a ${lane} blind pick.`,
    partialMatchups: (opponent: string) =>
      `Only OP.GG's top matchups against ${opponent} could be loaded, so some champions may be missing.`,
    laneUnchecked: (lane: string) =>
      `OP.GG's ${lane} champion list couldn't be loaded, so picks weren't checked against it.`,
    opponentFailed: (opponent: string) => `OP.GG matchup data for ${opponent} couldn't be loaded.`,
    noCounters: (opponent: string) => `OP.GG returned no counters for ${opponent} in this lane.`,
    aggregate: "Win rates are OP.GG ranked aggregates across all tiers and don't guarantee individual results.",
    mainLane: (champion: string, lane: string) =>
      `Showing ${lane}, ${champion}'s most played lane. Say so if you play another lane.`,
    generalBuild: "This is the general build, not specific to a matchup.",
    matchupBuildFailed: (opponent: string) =>
      `The build against ${opponent} couldn't be loaded, so this is the general build.`,
    buildSample: "Builds are the most played choices in OP.GG ranked games.",
    personalScope: "Personal records come from OP.GG's ranked snapshot and may combine lanes and queues.",
    laneList: (lane: string) => `Only champions in OP.GG's ${lane} list are considered.`,
    difficulty: "Difficulty is OP.GG's coarse 0–10 rating, not a guarantee that a champion is easy.",
    laneFailed: (lane: string) => `OP.GG's ${lane} champion list couldn't be loaded.`,
    noPoolInLane: (lane: string) => `None of your ranked champions are in OP.GG's ${lane} list.`,
    noAccessible: (max: number) => `No listed champion with difficulty ${max} or lower was found.`,
    noBan: (pick: string) => `No counter OP.GG returned beats ${pick} in this lane, so no ban is suggested.`,
    banFailed: (pick: string) => `Counter data for ${pick} couldn't be loaded, so no ban is suggested.`,
  },
};

type PickText = typeof en;

const zhCN: PickText = {
  lanes: { top: "上路", jungle: "打野", mid: "中路", adc: "下路", support: "辅助" },
  ask: {
    lane: "你打哪条路？",
    champion: "你玩哪个英雄？",
    opponent: "你要对线哪个英雄？",
    other: "我可以推荐克制某个敌方英雄的选择，或你所在分路的盲选。试试“上路铁男怎么打？”或“上路盲选推荐什么？”。",
  },
  message: {
    counter: (opponent, lane) => `${lane}对阵${opponent}的推荐：`,
    blind: (lane) => `${lane}盲选推荐：`,
    build: (champion, opponent, lane) => opponent ? `${lane}${champion}对阵${opponent}出装：` : `${lane}${champion}出装：`,
    insufficient: "目前 OP.GG 数据不足，无法给出推荐。",
  },
  reason: {
    statisticalCounter: (opponent, lane) => `在 OP.GG ${lane}英雄中，对${opponent}胜率最高的之一。`,
    poolPick: (opponent, games) => `对${opponent}占优，且你有 ${games} 场排位记录。`,
    blindPool: (lane, wins, games) => `在 OP.GG ${lane}榜单内的英雄中，你的个人胜率最高（${games} 场 ${wins} 胜）。`,
    smallSample: "样本较小。",
    accessible: (lane, max) => `难度不超过 ${max} 的上榜英雄中，${lane}胜率最高。`,
    ban: (pick) => `在 OP.GG 返回的${pick}克制英雄中，${pick}对其胜率最低。`,
  },
  limit: {
    noPlayer: "未提供 Riot ID，因此没有英雄池推荐。可以在资料页保存。",
    profileFailed: "无法加载你的 OP.GG 资料，因此没有英雄池推荐。",
    emptyPool: "你的 OP.GG 资料中没有排位英雄记录。",
    noPoolWinners: (opponent, lane) => `你的${lane}英雄对${opponent}都不占优。想选拿手英雄的话，可以问${lane}盲选。`,
    partialMatchups: (opponent) => `只加载到 OP.GG 对${opponent}的部分对局数据，可能遗漏一些英雄。`,
    laneUnchecked: (lane) => `无法加载 OP.GG ${lane}英雄榜单，因此未按分路筛选。`,
    opponentFailed: (opponent) => `无法加载${opponent}的 OP.GG 对局数据。`,
    noCounters: (opponent) => `OP.GG 没有返回${opponent}在该分路的克制英雄。`,
    aggregate: "胜率为 OP.GG 全段位排位汇总数据，不能保证个人对局结果。",
    mainLane: (champion, lane) => `按${champion}最常见的分路（${lane}）推荐；如果你打其他分路请告诉我。`,
    generalBuild: "这是通用出装，不针对具体对局。",
    matchupBuildFailed: (opponent) => `无法加载对阵${opponent}的出装，以下为通用出装。`,
    buildSample: "出装为 OP.GG 排位中最常见的选择。",
    personalScope: "个人战绩来自 OP.GG 排位快照，可能包含多个分路和队列。",
    laneList: (lane) => `只考虑 OP.GG ${lane}榜单中的英雄。`,
    difficulty: "难度是 OP.GG 的 0–10 粗略评分，不代表一定容易上手。",
    laneFailed: (lane) => `无法加载 OP.GG ${lane}英雄榜单。`,
    noPoolInLane: (lane) => `你的排位英雄都不在 OP.GG ${lane}榜单中。`,
    noAccessible: (max) => `榜单中没有找到难度不超过 ${max} 的英雄。`,
    noBan: (pick) => `OP.GG 返回的克制英雄中没有对${pick}占优的，因此不建议禁用。`,
    banFailed: (pick) => `无法加载${pick}的克制数据，因此没有禁用建议。`,
  },
};

export const pickText: Record<Locale, PickText> = { en, "zh-CN": zhCN };
