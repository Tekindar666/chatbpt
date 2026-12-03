import { describe, expect, it } from "vitest";
import { parseOpggText } from "./text-format";

describe("parseOpggText", () => {
  it("maps class headers to named fields, including nested lists", () => {
    const text = `class LolGetChampionAnalysis: data
class Data: strong_counters,weak_counters
class StrongCounter: champion_id,champion_name,play,win,my_win_rate

LolGetChampionAnalysis(Data([StrongCounter(420,"Illaoi",2173,1209,0.56)],[StrongCounter(27,"Singed",1078,501,0.46),StrongCounter(31,"Cho'Gath",1857,1008,0.54)]))`;
    expect(parseOpggText(text)).toEqual({
      data: {
        strong_counters: [
          { champion_id: 420, champion_name: "Illaoi", play: 2173, win: 1209, my_win_rate: 0.56 },
        ],
        weak_counters: [
          { champion_id: 27, champion_name: "Singed", play: 1078, win: 501, my_win_rate: 0.46 },
          { champion_id: 31, champion_name: "Cho'Gath", play: 1857, win: 1008, my_win_rate: 0.54 },
        ],
      },
    });
  });

  it("handles booleans, nulls, negatives, escapes, and empty lists", () => {
    const text = `class Root: a
class A: flag,missing,delta,name,items
Root(A(false,null,-1.5,"say \\"hi\\"",[]))`;
    expect(parseOpggText(text)).toEqual({
      a: { flag: false, missing: null, delta: -1.5, name: "say \"hi\"", items: [] },
    });
  });

  it("passes JSON responses through", () => {
    expect(parseOpggText("{\"data\":{\"x\":1}}")).toEqual({ data: { x: 1 } });
  });

  it("fails loudly on unknown classes or wrong arity", () => {
    expect(() => parseOpggText("class A: x\nB(1)")).toThrow(/Unknown class B/);
    expect(() => parseOpggText("class A: x,y\nA(1)")).toThrow(/expects 2 values/);
  });
});
