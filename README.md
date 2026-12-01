# chatbpt

A Next.js backend prototype for Chinese League of Legends counter and blind-pick recommendations using Codex SDK and OP.GG MCP. Frontend chat, persistence, build guides, and generated player analysis are not implemented yet.

## Run

```bash
pnpm install
pnpm dev
```

Codex needs authentication available to its CLI process, either a local Codex sign-in or an OpenAI API key. Keep credentials in the local environment or `.env.local`, never in browser code. The CLI runs as a local process; a deployment needs Node.js and the installed Codex native binary, not an Edge runtime.

## Recommendation endpoint

`POST /api/agent` returns a structured response, rather than the original `{ message }` chat wrapper. The model selects `counter_recommendations` for a named enemy or `blind_pick_recommendations` for a first pick with an unknown enemy laner. Ambiguous intent produces a clarification.

```bash
curl http://localhost:3000/api/agent \
  -H 'Content-Type: application/json' \
  --data '{"message":"我的英雄池里什么 counter 上路铁男？","player":{"game_name":"Tekindar666","tag_line":"8848","region":"NA"}}'
```

`message` must be a non-empty string of at most 4,000 characters. The optional `player` object contains `game_name`, `tag_line`, and `region`. Identity can also be supplied in the message. Missing or ambiguous information produces a structured clarification question.

### Counter response

The authoritative counter schema is `src/lib/counters/contract.ts`.

- `type`: `counter_recommendations`.
- `status`: `ok`, `needs_clarification`, or `insufficient_data`.
- `opponent`: champion ID, English name, and Chinese display name, or `null` when unresolved.
- `position`: `top`, `jungle`, `mid`, `adc`, `support`, or `null` when unresolved.
- `recommendations`: up to two distinct champions.
  - `champion`: ID, English name, and display name.
  - `category`: `statistical_counter`, `pool_pick`, or `both`.
  - `matchup_win_rate`: percentage from 0 to 100, against this opponent, not overall or personal win rate.
  - `matchup_games`: positive head-to-head sample size.
  - `player_games`: positive recorded player games, or `null` outside the fetched pool.
  - `assessment`: `favorable`, `even`, or `unfavorable`, describing whether the reported rate is above, at, or below 50%.
  - `reason`: short explanation in the user's language.
- `message`: introduction, clarification question, or insufficient-data explanation.
- `limitations`: missing coverage and other evidence qualifications.

A statistical pick is the highest reported matchup win rate among counters returned by OP.GG, not a claim about every champion. A pool pick is the highest available matchup win rate among champions in the fetched profile snapshot, even if below 50%. Any champion with at least one recorded game qualifies. Larger matchup samples, then lower numeric champion IDs, break ties. A champion filling both categories appears once.

OP.GG analysis exposes selected counter lists, not a complete matchup matrix. A pool champion can therefore have no usable matchup evidence even after its analysis is fetched. Return only supported categories, disclose incomplete coverage, and never substitute overall win rates. If neither category is supported, return `insufficient_data` with no picks.

### Blind-pick response

Use the same request shape, for example `message: "上路盲选推荐什么？各自 ban 谁？"`. No enemy champion is required. The authoritative schema is `src/lib/blind-picks/contract.ts`.

Shared fields are `status`, `position`, `message`, `limitations`, and up to two `recommendations`. `type` is `blind_pick_recommendations` and `opponent` is always `null`.

Each recommendation contains:

- `champion`: numeric ID, English name, and display name.
- `category`: `pool_pick`, `accessible_pick`, or `both`.
- `personal_record`: `{ games, wins, win_rate }`, or `null` when absent from the fetched pool.
- `role_win_rate` and `role_games`: aggregate OP.GG performance in the requested lane.
- `difficulty`: OP.GG's 0–10 rating; required and at most 5 for an accessible pick. It may be `null` for a pool-only pick.
- `ban`: `{ champion, pick_win_rate, matchup_games, reason }`, or `null` when no supported unfavorable matchup is available. `pick_win_rate` is the recommended champion's rate against the banned champion, not the reverse.
- `reason`: concise explanation in the user's language.

Selection policy:

1. Pool pick: highest **personal** win rate among snapshot champions present in OP.GG's lane list. Any recorded game qualifies: 1–0 beats 60–40. Break ties by personal games, then lower champion ID. Flag fewer than 10 personal games as a small sample, without excluding them. Personal records may combine roles and queues; do not label them as lane-specific performance.
2. Accessible pick: highest **role aggregate** win rate among returned lane champions with OP.GG difficulty **≤5**. Inspect difficulty in descending role-win-rate order, batching at most 10 champions per details request. Break ties by role sample size, then champion ID. This pick can be inside or outside the player's pool.
3. Merge duplicate category winners into one `both` pick.
4. For each pick, suggest the returned counter with the lowest pick-champion matchup rate below 50%, breaking ties by matchup sample size, then champion ID. Missing ban evidence produces `null` plus an explanation, not a fabricated ban.

Difficulty is a coarse upstream rating, not an independent ease-of-play judgment. These are recommendations with an unknown enemy laner, not proof of statistical blind-pick safety. Role-list eligibility, snapshot coverage, tool budgets, and selected matchup lists limit the available evidence. Expose these limitations rather than claim an exhaustive global winner.

HTTP errors:

- `400`: malformed JSON or invalid input.
- `502`: agent execution, timeout/budget, or output-validation failure. Raw upstream errors are not exposed.

## Harness

- `src/lib/agent/prompt.ts`: intent selection and composition of both policies with the alias skill.
- `src/lib/agent/contract.ts`: object-root model JSON Schema and mode-specific runtime validation. Mismatched or mixed response types are rejected.
- `src/lib/agent/run.ts`: shared Codex event handling, 120-second deadline, and a 14-call ceiling. Aborts when excess calls are observed; a dispatched excess call may already have started upstream.
- `src/lib/agent/result.ts`: requires completed profile and lane-meta calls for blind picks, difficulty calls for accessible picks, and champion-analysis calls for non-null bans.
- `src/lib/counters/`: counter policy, contract, and required profile/matchup-call validation; its existing runner delegates to the shared event loop.
- `src/lib/blind-picks/`: blind-pick policy, contract, personal-rate arithmetic checks, difficulty cutoff, and ban validation.
- `.agents/skills/chinese-champion-aliases/SKILL.md`: Chinese alias dictionary. The server reads and includes it in the prompt, so the agent does not need filesystem access to load it. Next.js tracing includes it in the route's build assets.

The model still interprets upstream data and performs ranking. Runtime validation checks structure, category consistency, percentage/sample ranges, and whether the required tools completed; it does **not** independently verify every returned number or ranking against upstream payloads. Prompt instructions are not a security boundary. This coding-agent prototype is not ready for unrestricted public traffic; auth/rate limits and stronger tool/process isolation remain future work.

Each request currently starts a fresh thread. There is no conversation history, browser cache, or database in this chunk.

## Checks

```bash
pnpm test
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

Tests use synthetic fixtures, not live OP.GG requests. Live requests use model/API quota and can return different statistics as upstream data changes.
