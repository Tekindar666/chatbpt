import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../agent/contract";
import { parseCatalog } from "../champions/catalog";
import { findPlayerInMessages, parseMessage, resolveIntent } from "./parse";

const catalog = parseCatalog(readFileSync(".agents/skills/chinese-champion-aliases/SKILL.md", "utf8"));
const user = (content: string): ChatMessage => ({ role: "user", content });
const assistant = (content: string): ChatMessage => ({ role: "assistant", content });
const resolve = (...messages: ChatMessage[]) => resolveIntent(messages, catalog);

describe("parseMessage", () => {
  it.each([
    ["上路铁男怎么打？", [82], "top"],
    ["中路劫怎么打", [238], "mid"],
    ["how do I beat Dr. Mundo top", [36], "top"],
    ["counter mf bot", [21], "adc"],
    ["辅助布隆", [201], "support"],
  ])("%s", (text, ids, position) => {
    expect(parseMessage(text, catalog)).toMatchObject({ championIds: ids, position, ambiguous: false });
  });

  it("does not read champions or lanes inside unrelated words", () => {
    expect(parseMessage("这个英雄容易上手吗，要谨慎", catalog).championIds).toEqual([]);
    expect(parseMessage("狂野女猎手", catalog)).toMatchObject({ championIds: [76], position: null });
    expect(parseMessage("stop the bottle", catalog).position).toBeNull();
  });

  it("flags ambiguous aliases and conflicting lanes", () => {
    expect(parseMessage("电耗子怎么打", catalog).ambiguous).toBe(true);
    expect(parseMessage("上路还是中路", catalog).ambiguous).toBe(true);
  });
});

describe("resolveIntent", () => {
  it("resolves a direct counter question", () => {
    expect(resolve(user("上路铁男怎么打？"))).toEqual({
      intent: { mode: "counter", championId: null, opponentId: 82, position: "top" }, needsLlm: false,
    });
  });

  it("resolves blind picks without an opponent", () => {
    expect(resolve(user("top lane blind pick?")).intent)
      .toEqual({ mode: "blind_pick", championId: null, opponentId: null, position: "top" });
  });

  it("fills a missing lane from a follow-up", () => {
    expect(resolve(user("铁男怎么打？"), assistant("你打哪条路？"), user("上路")).intent)
      .toEqual({ mode: "counter", championId: null, opponentId: 82, position: "top" });
  });

  it("keeps the topic and switches only what the follow-up changes", () => {
    const history = [user("上路铁男怎么打？"), assistant("…")];
    expect(resolve(...history, user("那中路呢？")).intent)
      .toEqual({ mode: "counter", championId: null, opponentId: 82, position: "mid" });
    expect(resolve(...history, user("那剑魔呢？")).intent)
      .toEqual({ mode: "counter", championId: null, opponentId: 266, position: "top" });
    expect(resolve(...history, user("那盲选呢？")).intent)
      .toEqual({ mode: "blind_pick", championId: null, opponentId: null, position: "top" });
  });

  it("sends every build question to the LLM", () => {
    for (const text of ["what should I build on Garen?", "剑魔出装", "上路铁男怎么打，出装呢", "sylas runes", "我选剑魔，加点呢"]) {
      expect(resolve(user(text))).toEqual({
        intent: { mode: null, championId: null, opponentId: null, position: text.includes("上路") ? "top" : null },
        needsLlm: true,
      });
    }
    expect(resolve(user("上路打奥拉夫"), assistant("…"), user("我选剑魔，出装呢？")).needsLlm).toBe(true);
  });

  it("keeps skill tips and combos out of scope without an LLM", () => {
    expect(resolve(user("剑魔连招")).intent.mode).toBe("other");
    expect(resolve(user("Garen skills guide")).intent.mode).toBe("other");
  });

  it("does not use a build question's champion as a later opponent", () => {
    expect(resolve(user("盖伦出装"), assistant("…"), user("上路")).needsLlm).toBe(true);
  });

  it("asks the LLM when the message is unclear", () => {
    expect(resolve(user("蒙多打剑魔")).needsLlm).toBe(true);
    expect(resolve(user("电耗子怎么打")).needsLlm).toBe(true);
    expect(resolve(user("hello")).needsLlm).toBe(true);
  });

  it("treats a counter question without a champion as a counter with a missing opponent", () => {
    expect(resolve(user("上路被克制怎么办")).intent)
      .toEqual({ mode: "counter", championId: null, opponentId: null, position: "top" });
  });
});

describe("findPlayerInMessages", () => {
  it("reads a Riot ID with an uppercase region", () => {
    expect(findPlayerInMessages([user("上路铁男 Tekindar666#8848 NA")]))
      .toEqual({ game_name: "Tekindar666", tag_line: "8848", region: "NA" });
  });

  it("ignores lowercase words that look like regions", () => {
    expect(findPlayerInMessages([user("help me, I am Faker#KR1")])).toBeNull();
  });
});
