# chatbpt

League of Legends counter picks, blind picks, and builds from OP.GG data, with a stateless Next.js chat UI, a saved player profile, English and Simplified Chinese.

## Run

```bash
pnpm install
pnpm dev
```

Set `OPENAI_API_KEY` in `.env.local` (and in the Vercel project's environment variables). LLM calls go straight to the OpenAI Responses API with structured outputs (`src/lib/llm/openai.ts`) and bill to that key. Deploy to the Node.js runtime, not Edge.

Set `APP_PASSWORD` the same way. Every page redirects to `/login` and every API route returns 401 until the visitor enters that password. If it is unset, nobody can get in.

## Access

There is no user database. `src/proxy.ts` checks an httpOnly `auth` cookie of the form `expiresAt.HMAC(APP_PASSWORD, expiresAt)` (`src/lib/auth/token.ts`), set by the login Server Action for 14 days. The expiry is signed, so it cannot be extended by hand. Changing `APP_PASSWORD` logs everyone out. There is no rate limit on login attempts, so use a long password.

## How a chat request works

```mermaid
flowchart LR
  M[Messages] --> R{Rule parser}
  R -->|clear| D[OP.GG calls in parallel, cached]
  R -->|unclear| L[Fast LLM intent parse] --> D
  D --> K[Rank picks in code] --> UI[Reply]
  UI -.->|background| S[LLM summary]
```

1. **Intent** (`src/lib/intent/`): rules resolve mode (counter or blind pick), opponent, and lane from the alias table in `.agents/skills/chinese-champion-aliases/SKILL.md`. Follow-ups fill missing details from earlier user messages. Unclear messages, and every build question (出装, 符文, 加点, build, runes…), go to `gpt-5.6-luna`, falling back to `gpt-6-luna`. For builds the LLM tells the user's champion apart from the opponent using the conversation, so "我选剑魔，出装呢？" after a counter list means Aatrox against that opponent.
2. **Data** (`src/lib/opgg/`): one shared OP.GG MCP connection, a parser for OP.GG's text format, zod-checked responses, and an in-memory cache: lane lists and matchup lists for 6 h, difficulty for 24 h, profiles for 5 min. The chat page preloads the saved profile through `/api/warm`. Icons come from Riot's Data Dragon (`src/lib/ddragon/`): the latest patch plus its item, spell, rune, and champion lists, cached for 6 h.
3. **Ranking** (`src/lib/picks/`): plain functions, unit-tested with fake data.
   - Counter: uses the opponent's full lane matchup list (~60 champions) from the undocumented `data.counters` field of `lol_get_lane_matchup_guide`. If that fails, it falls back to the 3-per-list counters from `lol_get_champion_analysis` and says so. Only champions on OP.GG's lane list that win the matchup (> 50%) count. Pool picks come first: up to 2 of the player's ranked champions, most personal games first. Then up to 4 statistical counters by win rate. With no winning pool champion, the reply suggests asking for a blind pick instead. If the lane list fails to load, the lane check is skipped and the reply says so.
   - Blind pick: the pool pick is the highest personal win rate among pool champions on OP.GG's lane list. The accessible pick is the highest lane win rate with OP.GG difficulty ≤ 5. Each pick suggests banning its worst returned counter below 50%.
   - Ties break by larger sample, then lower champion ID. If one champion wins both categories, it appears once.
   - Build (`src/lib/picks/build.ts`): with an opponent, the matchup build from `lol_get_lane_matchup_guide`; otherwise the general build from `lol_get_champion_analysis`. Each piece (runes, spells, starter, boots, 3-item core, skill priority) is the most played option, not the highest win rate. Matchup core builds can have small samples, so the reply shows the core's games and win rate. A missing lane defaults to the champion's most played lane (`role_rate`), and the reply says so. OP.GG's matchup tip is English-only, so Chinese replies omit it. Builds skip the background summary. The server resolves OP.GG IDs to Data Dragon icon URLs; the contract only accepts URLs on that CDN, and an unknown ID or a Data Dragon outage just means no icon.
4. **Reply**: templated text in the request's locale (`src/lib/picks/text.ts`), validated against `src/lib/agent/contract.ts`. The client then requests a 1–2 sentence summary from `/api/summary` using the selected model.

Typical latency: 1–4 s, or milliseconds when cached, plus one LLM call when the LLM parses intent. The summary arrives a few seconds later. (Latencies were measured through Codex and should drop with direct API calls; not yet re-measured.)

## API

| Route | Body | Returns |
|---|---|---|
| `POST /api/agent` | `{ messages, player?, model?, locale? }` | Counter, blind-pick, or build response |
| `POST /api/summary` | `{ response, locale, model? }` | `{ summary }` |
| `POST /api/analysis` | `{ player, model?, locale? }` | `{ analysis }` (Markdown, written by one LLM call from the OP.GG profile fetched in code) |
| `POST /api/warm` | `{ player }` | 204 |

`messages` holds 1–10 `{ role, content }` items, ending with a user message. `player` is `{ game_name, tag_line, region }`; `region` is one of OP.GG's 18 region codes. `model` is one of the IDs in `src/lib/models.ts`. `locale` is `en` or `zh-CN`.

## Frontend

- `/` is the chat. The conversation lives only in React state and is lost on reload. Each assistant message keeps its text (sent back as context) and its response object; builds render as a card with icons (`src/app/build-card.tsx`), everything else as Markdown.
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

- **Not ready for public traffic:** no auth or rate limits in the app. The beta relies on Vercel Deployment Protection (All Deployments + a Shareable Link) and the OpenAI project's spending cap.
