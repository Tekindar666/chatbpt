import type { AgentRequest } from "../agent/contract";
import { agentResponseSchema } from "../agent/contract";
import type { Player } from "../analysis/contract";
import type { BlindPickResponse } from "../blind-picks/contract";
import type { BuildResponse } from "../builds/contract";
import { findByName, type Catalog, type Champion } from "../champions/catalog";
import type { CounterResponse } from "../counters/contract";
import { iconResolver, type IconSet } from "../ddragon/icons";
import type { Locale } from "../i18n/locales";
import { findPlayerInMessages, resolveIntent, type Intent } from "../intent/parse";
import type { BuildData, LaneEntry, Matchup, Matchups, PoolEntry, Position } from "../opgg/api";
import { mainPosition, selectBuild } from "./build";
import {
  MAX_EASY_DIFFICULTY, accessiblePick, allMatchups, blindPoolPick, chooseBan, matchupsInto, poolPicks,
  rankLane, statisticalCounters, type Evidence, type RankedLaneEntry,
} from "./rank";
import { pickText } from "./text";

export type RecommendDeps = {
  getRankedPool: (player: Player, signal?: AbortSignal) => Promise<PoolEntry[]>;
  getMatchups: (championKey: string, position: Position, signal?: AbortSignal) => Promise<Matchups>;
  getLaneMatchups: (championKey: string, position: Position, signal?: AbortSignal) => Promise<Matchup[]>;
  getLaneMeta: (position: Position, signal?: AbortSignal) => Promise<LaneEntry[]>;
  getDifficulties: (championKeys: string[], signal?: AbortSignal) => Promise<Map<number, number>>;
  getMainPositions: (signal?: AbortSignal) => Promise<Map<string, Position>>;
  getBuild: (championKey: string, position: Position, opponentKey: string | null, locale: Locale,
    signal?: AbortSignal) => Promise<BuildData>;
  getIcons: () => Promise<IconSet>;
  parseIntent: (request: AgentRequest, signal?: AbortSignal) => Promise<Intent>;
};

export type AgentResult = CounterResponse | BlindPickResponse | BuildResponse;
export type Timings = { intent: number; data: number; llm: boolean };

type Settled<T> = { ok: true; value: T } | { ok: false };

const settle = <T>(promise: Promise<T>): Promise<Settled<T>> =>
  promise.then((value) => ({ ok: true as const, value }), () => ({ ok: false as const }));

const round2 = (value: number) => Math.round(value * 100) / 100;

export async function recommend(
  request: AgentRequest,
  deps: RecommendDeps,
  catalog: Catalog,
  signal?: AbortSignal,
): Promise<{ response: AgentResult; timings: Timings }> {
  const started = Date.now();
  const locale: Locale = request.locale ?? "zh-CN";
  const player = request.player ?? findPlayerInMessages(request.messages);
  const pool = player ? settle(deps.getRankedPool(player, signal)) : null;

  const resolved = resolveIntent(request.messages, catalog);
  const needsLlm = resolved.needsLlm;
  let intent = resolved.intent;
  if (needsLlm) {
    const parsed = await settle(deps.parseIntent(request, signal));
    intent = parsed.ok ? parsed.value : { mode: "other", championId: null, opponentId: null, position: null };
  }
  const intentDone = Date.now();

  const context = new ReplyContext(locale, catalog);
  const response = await answer(intent, context, deps, pool, signal);
  return {
    response: agentResponseSchema.parse(response) as AgentResult,
    timings: { intent: intentDone - started, data: Date.now() - intentDone, llm: needsLlm },
  };
}

class ReplyContext {
  readonly t;

  constructor(readonly locale: Locale, readonly catalog: Catalog) {
    this.t = pickText[locale];
  }

  champion(id: number) {
    const champion = this.catalog.byId.get(id);
    if (!champion) throw new Error(`Unknown champion ${id}`);
    return champion;
  }

  label(champion: Champion) {
    return this.locale === "en" ? champion.name : champion.zhName;
  }

  summary(id: number) {
    const champion = this.champion(id);
    return { id, english_name: champion.name, display_name: this.label(champion) };
  }
}

async function answer(
  intent: Intent,
  context: ReplyContext,
  deps: RecommendDeps,
  pool: Promise<Settled<PoolEntry[]>> | null,
  signal?: AbortSignal,
): Promise<AgentResult> {
  const { t } = context;
  if (intent.mode === "build") return build(intent, context, deps, signal);
  if (intent.mode !== "counter" && intent.mode !== "blind_pick") {
    return counterClarification(t.ask.other, null, intent.position);
  }
  if (intent.mode === "counter" && intent.opponentId === null) {
    return counterClarification(t.ask.opponent, null, intent.position);
  }
  if (!intent.position) {
    return intent.mode === "counter"
      ? counterClarification(t.ask.lane, context.summary(intent.opponentId!), null)
      : blindResponse("needs_clarification", null, [], t.ask.lane, []);
  }
  return intent.mode === "counter"
    ? counter(context.champion(intent.opponentId!), intent.position, context, deps, pool, signal)
    : blind(intent.position, context, deps, pool, signal);
}

function counterClarification(
  message: string,
  opponent: CounterResponse["opponent"],
  position: Position | null,
): CounterResponse {
  return {
    type: "counter_recommendations", status: "needs_clarification",
    opponent, position, recommendations: [], message, limitations: [],
  };
}

function blindResponse(
  status: BlindPickResponse["status"],
  position: Position | null,
  recommendations: BlindPickResponse["recommendations"],
  message: string,
  limitations: string[],
): BlindPickResponse {
  return { type: "blind_pick_recommendations", status, opponent: null, position, recommendations, message, limitations };
}

const rankLaneByName = (entries: LaneEntry[], catalog: Catalog) =>
  rankLane(entries, (name) => findByName(catalog, name)?.id);

const laneIdSet = (entries: LaneEntry[], catalog: Catalog) =>
  new Set(rankLaneByName(entries, catalog).map((entry) => entry.id));

const assessment = (rate: number) => rate > 50 ? "favorable" : rate < 50 ? "unfavorable" : "even";

async function counter(
  opponent: Champion,
  position: Position,
  context: ReplyContext,
  deps: RecommendDeps,
  poolPromise: Promise<Settled<PoolEntry[]>> | null,
  signal?: AbortSignal,
): Promise<CounterResponse> {
  const { t } = context;
  const opponentName = context.label(opponent);
  const lane = t.lanes[position];
  const [laneMatchups, laneMeta, pool] = await Promise.all([
    settle(deps.getLaneMatchups(opponent.opggKey, position, signal)),
    settle(deps.getLaneMeta(position, signal)),
    poolPromise,
  ]);
  let entries: Matchup[] | null = laneMatchups.ok ? laneMatchups.value : null;
  if (!entries) {
    const top = await settle(deps.getMatchups(opponent.opggKey, position, signal));
    entries = top.ok ? allMatchups(top.value) : null;
  }
  const partial = !laneMatchups.ok && entries !== null;
  const laneIds = laneMeta.ok ? laneIdSet(laneMeta.value, context.catalog) : null;
  const inLane = (id: number) => !laneIds || laneIds.has(id);
  const poolEntries = pool?.ok
    ? pool.value.filter((entry) => entry.id !== opponent.id && context.catalog.byId.has(entry.id))
    : [];
  const lanePool = poolEntries.filter((entry) => inLane(entry.id));

  const evidence = entries ? matchupsInto(opponent.id, entries, inLane) : [];
  const counters = statisticalCounters(evidence);
  const fromPool = poolPicks(evidence, lanePool);
  const pooled = new Set(fromPool.map((pick) => pick.id));
  const countered = new Set(counters.map((pick) => pick.id));

  const gamesFor = (id: number) => poolEntries.find((entry) => entry.id === id)?.games ?? null;

  const recommendation = (pick: Evidence, category: "statistical_counter" | "pool_pick" | "both") => {
    const games = gamesFor(pick.id);
    const reasons = [
      ...(category !== "statistical_counter" ? [t.reason.poolPick(opponentName, games!)] : []),
      ...(category !== "pool_pick" ? [t.reason.statisticalCounter(opponentName, lane)] : []),
    ];
    return {
      champion: context.summary(pick.id), category,
      matchup_win_rate: pick.rate, matchup_games: pick.games,
      player_games: games, assessment: assessment(pick.rate), reason: reasons.join(" "),
    } satisfies CounterResponse["recommendations"][number];
  };

  const recommendations = [
    ...fromPool.map((pick) => recommendation(pick, countered.has(pick.id) ? "both" : "pool_pick")),
    ...counters.filter((pick) => !pooled.has(pick.id))
      .map((pick) => recommendation(pick, "statistical_counter")),
  ];

  const limitations = [
    ...(!entries ? [t.limit.opponentFailed(opponentName)] : []),
    ...(partial ? [t.limit.partialMatchups(opponentName)] : []),
    ...(entries && !counters.length ? [t.limit.noCounters(opponentName)] : []),
    ...(!laneMeta.ok ? [t.limit.laneUnchecked(lane)] : []),
    ...(!pool ? [t.limit.noPlayer] : !pool.ok ? [t.limit.profileFailed] : []),
    ...(pool?.ok && !poolEntries.length ? [t.limit.emptyPool] : []),
    ...(poolEntries.length && !lanePool.length ? [t.limit.noPoolInLane(lane)] : []),
    ...(entries && lanePool.length && !fromPool.length ? [t.limit.noPoolWinners(opponentName, lane)] : []),
    t.limit.aggregate,
  ];

  return {
    type: "counter_recommendations",
    status: recommendations.length ? "ok" : "insufficient_data",
    opponent: context.summary(opponent.id),
    position,
    recommendations,
    message: recommendations.length ? t.message.counter(opponentName, lane) : t.message.insufficient,
    limitations,
  };
}

async function blind(
  position: Position,
  context: ReplyContext,
  deps: RecommendDeps,
  poolPromise: Promise<Settled<PoolEntry[]>> | null,
  signal?: AbortSignal,
): Promise<BlindPickResponse> {
  const { t, catalog } = context;
  const lane = t.lanes[position];
  const [laneMeta, pool] = await Promise.all([settle(deps.getLaneMeta(position, signal)), poolPromise]);
  if (!laneMeta.ok) {
    return blindResponse("insufficient_data", position, [], t.message.insufficient,
      [t.limit.laneFailed(lane), t.limit.aggregate]);
  }

  const ranked = rankLaneByName(laneMeta.value, catalog);
  const laneById = new Map(ranked.map((entry) => [entry.id, entry]));
  const poolPick = pool?.ok ? blindPoolPick(pool.value, new Set(laneById.keys())) : null;
  const banData = new Map<number, Promise<Settled<Matchups>>>();
  const loadBan = (id: number) => {
    if (!banData.has(id)) {
      banData.set(id, settle(deps.getMatchups(context.champion(id).opggKey, position, signal)));
    }
    return banData.get(id)!;
  };
  if (poolPick) void loadBan(poolPick.id);

  const difficulties = new Map<number, number>();
  let accessible: { pick: RankedLaneEntry; difficulty: number } | null = null;
  for (let round = 0; round < 6; round++) {
    const step = accessiblePick(ranked, difficulties);
    if (step.status === "found") accessible = step;
    if (step.status !== "needs") break;
    const loaded = await settle(deps.getDifficulties(step.ids.map((id) => context.champion(id).opggKey), signal));
    if (!loaded.ok) break;
    for (const id of step.ids) difficulties.set(id, loaded.value.get(id) ?? Number.POSITIVE_INFINITY);
  }
  if (accessible) void loadBan(accessible.pick.id);

  const poolRecord = (id: number) => {
    const entry = pool?.ok ? pool.value.find((item) => item.id === id) : undefined;
    return entry
      ? { games: entry.games, wins: entry.wins, win_rate: round2(100 * entry.wins / entry.games) }
      : null;
  };

  const picks: { id: number; category: "pool_pick" | "accessible_pick" | "both" }[] =
    poolPick && accessible && poolPick.id === accessible.pick.id
      ? [{ id: poolPick.id, category: "both" }]
      : [
        ...(poolPick ? [{ id: poolPick.id, category: "pool_pick" as const }] : []),
        ...(accessible ? [{ id: accessible.pick.id, category: "accessible_pick" as const }] : []),
      ];

  const limitations: string[] = [];
  const recommendations = await Promise.all(picks.map(async ({ id, category }) => {
    const champion = context.champion(id);
    const name = context.label(champion);
    const laneEntry = laneById.get(id)!;
    const record = poolRecord(id);
    const matchups = await loadBan(id);
    const ban = matchups.ok ? chooseBan(id, matchups.value) : null;
    if (!matchups.ok) limitations.push(t.limit.banFailed(name));
    else if (!ban) limitations.push(t.limit.noBan(name));

    const reasons = [
      ...(category !== "accessible_pick" && record
        ? [t.reason.blindPool(lane, record.wins, record.games), ...(record.games < 10 ? [t.reason.smallSample] : [])]
        : []),
      ...(category !== "pool_pick" ? [t.reason.accessible(lane, MAX_EASY_DIFFICULTY)] : []),
    ];
    return {
      champion: context.summary(id),
      category,
      personal_record: record,
      role_win_rate: laneEntry.rate,
      role_games: laneEntry.games,
      difficulty: difficulties.get(id) !== undefined && Number.isFinite(difficulties.get(id))
        ? difficulties.get(id)!
        : null,
      ban: ban ? {
        champion: context.summary(ban.id),
        pick_win_rate: ban.rate,
        matchup_games: ban.games,
        reason: t.reason.ban(name),
      } : null,
      reason: reasons.join(" "),
    } satisfies BlindPickResponse["recommendations"][number];
  }));

  limitations.unshift(
    ...(!pool ? [t.limit.noPlayer] : !pool.ok ? [t.limit.profileFailed] : []),
    ...(pool?.ok && !poolPick ? [pool.value.length ? t.limit.noPoolInLane(lane) : t.limit.emptyPool] : []),
    ...(pool?.ok && poolPick ? [t.limit.personalScope] : []),
    t.limit.laneList(lane),
    accessible ? t.limit.difficulty : t.limit.noAccessible(MAX_EASY_DIFFICULTY),
  );
  limitations.push(t.limit.aggregate);

  return blindResponse(
    recommendations.length ? "ok" : "insufficient_data",
    position,
    recommendations,
    recommendations.length ? t.message.blind(lane) : t.message.insufficient,
    limitations,
  );
}

function buildResponse(
  status: BuildResponse["status"],
  fields: Pick<BuildResponse, "champion" | "opponent" | "position" | "message">,
  result: BuildResponse["build"] = null,
  limitations: string[] = [],
): BuildResponse {
  return { type: "build_recommendation", status, ...fields, build: result, limitations };
}

async function build(
  intent: Intent,
  context: ReplyContext,
  deps: RecommendDeps,
  signal?: AbortSignal,
): Promise<BuildResponse> {
  const { t, locale, catalog } = context;
  const opponent = intent.opponentId !== null ? context.champion(intent.opponentId) : null;
  const opponentSummary = opponent ? context.summary(opponent.id) : null;
  if (intent.championId === null) {
    return buildResponse("needs_clarification", {
      champion: null, opponent: opponentSummary, position: intent.position, message: t.ask.champion,
    });
  }
  const champion = context.champion(intent.championId);
  const name = context.label(champion);

  let position = intent.position;
  if (!position) {
    const main = await settle(deps.getMainPositions(signal));
    position = main.ok ? mainPosition(main.value, champion.id, catalog) : null;
  }
  const fields = { champion: context.summary(champion.id), opponent: opponentSummary, position };
  if (!position) return buildResponse("needs_clarification", { ...fields, message: t.ask.lane });
  const lane = t.lanes[position];

  const icons = settle(deps.getIcons());
  const general = () => settle(deps.getBuild(champion.opggKey, position, null, locale, signal));
  let data = opponent
    ? await settle(deps.getBuild(champion.opggKey, position, opponent.opggKey, locale, signal))
    : await general();
  const matchupFailed = opponent !== null && !data.ok;
  if (matchupFailed) data = await general();

  const loaded = await icons;
  const resolve = iconResolver(loaded.ok ? loaded.value : null);
  // OP.GG only writes matchup tips in English.
  const selected = data.ok ? selectBuild(data.value, resolve, { includeTip: locale === "en" }) : null;
  const usable = selected && (selected.core || selected.runes);
  const shownOpponent = opponent && !matchupFailed ? opponentSummary : null;
  const limitations = [
    ...(!intent.position ? [t.limit.mainLane(name, lane)] : []),
    ...(matchupFailed ? [t.limit.matchupBuildFailed(context.label(opponent))] : []),
    ...(!opponent ? [t.limit.generalBuild] : []),
    t.limit.buildSample,
  ];
  if (!usable) {
    return buildResponse("insufficient_data", { ...fields, message: t.message.insufficient }, null, limitations);
  }
  return buildResponse("ok", {
    ...fields,
    opponent: shownOpponent,
    message: t.message.build(name, shownOpponent ? context.label(opponent!) : null, lane),
  }, {
    ...selected,
    portraits: {
      champion: resolve.champion(champion.id),
      opponent: shownOpponent ? resolve.champion(shownOpponent.id) : null,
    },
  }, limitations);
}
