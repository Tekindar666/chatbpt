import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCatalog } from "../champions/catalog";
import { buildIntentPrompt, intentFromLlm } from "./llm-intent";

const catalog = parseCatalog(readFileSync(".agents/skills/chinese-champion-aliases/SKILL.md", "utf8"));
const AATROX = 266, OLAF = 2;
const result = (overrides: Partial<Parameters<typeof intentFromLlm>[0]>) => ({
  mode: "build" as const, my_champion_id: AATROX, opponent_id: OLAF, position: "top" as const, ...overrides,
});

describe("intentFromLlm", () => {
  it("keeps the user's champion and the opponent for builds", () => {
    expect(intentFromLlm(result({}), catalog))
      .toEqual({ mode: "build", championId: AATROX, opponentId: OLAF, position: "top" });
  });

  it("drops unknown IDs and an opponent equal to the user's champion", () => {
    expect(intentFromLlm(result({ my_champion_id: 99999 }), catalog).championId).toBeNull();
    expect(intentFromLlm(result({ opponent_id: AATROX }), catalog).opponentId).toBeNull();
  });

  it("ignores my_champion_id outside builds", () => {
    expect(intentFromLlm(result({ mode: "counter" }), catalog))
      .toEqual({ mode: "counter", championId: null, opponentId: OLAF, position: "top" });
    expect(intentFromLlm(result({ mode: "blind_pick" }), catalog))
      .toEqual({ mode: "blind_pick", championId: null, opponentId: null, position: "top" });
  });
});

describe("buildIntentPrompt", () => {
  it("explains builds and keeps the conversation as data", () => {
    const messages = [{ role: "user" as const, content: "我选剑魔，出装呢？" }];
    const prompt = buildIntentPrompt(messages, "剑魔 → Aatrox");
    expect(prompt).toContain("- build:");
    expect(prompt).toContain("my_champion_id");
    expect(prompt).toContain(JSON.stringify(messages));
  });
});
