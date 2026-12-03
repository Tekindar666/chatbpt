# chatbpt

League of Legends counter and blind-pick recommendations from OP.GG data, with a stateless Next.js chat UI, a saved player profile, English and Simplified Chinese.

## Run

```bash
pnpm install
pnpm dev
```

Codex must be signed in (`codex login`) or have a valid `OPENAI_API_KEY` in `.env.local`. Codex runs as a local process, so deploy to Node.js, not an Edge runtime.

## How a chat request works

```mermaid
flowchart LR
  M[Messages] --> R{Rule parser}
  R -->|clear| D[OP.GG calls in parallel, cached]
  R -->|unclear| L[Fast LLM intent parse] --> D
  D --> K[Rank picks in code] --> UI[Reply]
  UI -.->|background| S[LLM summary]
```

1. **Intent** (`src/lib/intent/`): rules resolve mode (counter or blind pick), opponent, and lane from the alias table in `.agents/skills/chinese-champion-aliases/SKILL.md`. Follow-ups fill missing details from earlier user messages. Unclear messages go to `gpt-5.6-luna`, falling back to `gpt-6-luna`.
2. **Data** (`src/lib/opgg/`): one shared OP.GG MCP connection, a parser for OP.GG's text format, zod-checked responses, and an in-memory cache: lane lists and matchup lists for 6 h, difficulty for 24 h, profiles for 5 min. The chat page preloads the saved profile through `/api/warm`.
3. **Ranking** (`src/lib/picks/`): plain functions, unit-tested with fake data.
   - Counter: uses the opponent's full lane matchup list (~60 champions) from the undocumented `data.counters` field of `lol_get_lane_matchup_guide`. If that fails, it falls back to the 3-per-list counters from `lol_get_champion_analysis` and says so. Only champions on OP.GG's lane list that win the matchup (> 50%) count. Pool picks come first: up to 2 of the player's ranked champions, most personal games first. Then up to 4 statistical counters by win rate. With no winning pool champion, the reply suggests asking for a blind pick instead. If the lane list fails to load, the lane check is skipped and the reply says so.
   - Blind pick: the pool pick is the highest personal win rate among pool champions on OP.GG's lane list. The accessible pick is the highest lane win rate with OP.GG difficulty ≤ 5. Each pick suggests banning its worst returned counter below 50%.
   - Ties break by larger sample, then lower champion ID. If one champion wins both categories, it appears once.
4. **Reply**: templated text in the request's locale (`src/lib/picks/text.ts`), validated against `src/lib/agent/contract.ts`. The client then requests a 1–2 sentence summary from `/api/summary` using the selected model.

Typical latency: 1–4 s, or milliseconds when cached; 4–8 s when the LLM parses intent. The summary arrives about 5 s later.

## API

| Route | Body | Returns |
|---|---|---|
| `POST /api/agent` | `{ messages, player?, model?, locale? }` | Counter or blind-pick response |
| `POST /api/summary` | `{ response, locale, model? }` | `{ summary }` |
| `POST /api/analysis` | `{ player, model?, locale? }` | `{ analysis }` (Markdown) |
| `POST /api/warm` | `{ player }` | 204 |

`messages` holds 1–10 `{ role, content }` items, ending with a user message. `player` is `{ game_name, tag_line, region }`; `region` is one of OP.GG's 18 region codes. `model` is one of the IDs in `src/lib/models.ts`. `locale` is `en` or `zh-CN`.

## Frontend

- `/` is the chat. The conversation lives only in React state and is lost on reload.
- `/profile` saves a Riot ID and generated analysis in localStorage.
- The navbar holds the model and language selectors. The model is saved in localStorage, the language in a cookie so the server renders the right language.

## Checks

```bash
pnpm test           # unit tests
pnpm lint
pnpm exec tsc --noEmit
pnpm test:e2e       # build + Playwright, with mocked API responses
pnpm test:e2e:live  # one real request; uses OP.GG and model quota
```

## TODO

- **The old agent code is unused:** `src/lib/agent/{prompt,run,result}.ts`, `src/lib/counters/{run,prompt}.ts`, `src/lib/blind-picks/prompt.ts`.
- **Not ready for public traffic:** no auth or rate limits, and Codex writes a session log for every LLM call to `~/.codex/sessions` on the server.
