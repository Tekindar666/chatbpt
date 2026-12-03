import { describe, expect, it } from "vitest";
import { DDRAGON_CDN, iconResolver, parseImages, parseItems, parseRunes } from "./icons";

const champions = { data: {
  Aatrox: { key: "266", image: { full: "Aatrox.png" } },
  MonkeyKing: { key: "62", image: { full: "MonkeyKing.png" } },
} };
const spells = { data: {
  SummonerFlash: { key: "4", image: { full: "SummonerFlash.png" } },
  SummonerDot: { key: "14", image: { full: "SummonerDot.png" } },
  SummonerSnowURFSnowball_Mark: { key: "SNOW", image: { full: "Snowball.png" } },
} };
const items = { data: { "6692": {}, "3047": {}, "notAnItem": {} } };
const runes = [{
  id: 8000, icon: "perk-images/Styles/7201_Precision.png",
  slots: [{ runes: [{ id: 8010, icon: "perk-images/Styles/Precision/Conqueror/Conqueror.png" }] }],
}];

const set = {
  version: "16.23.1",
  items: parseItems(items),
  spells: parseImages(spells),
  runes: parseRunes(runes),
  champions: parseImages(champions),
};

describe("Data Dragon parsers", () => {
  it("map numeric IDs to image files", () => {
    expect(set.champions).toEqual(new Map([[266, "Aatrox.png"], [62, "MonkeyKing.png"]]));
    expect(set.spells).toEqual(new Map([[4, "SummonerFlash.png"], [14, "SummonerDot.png"]]));
    expect(set.items).toEqual(new Set([6692, 3047]));
    expect(set.runes.get(8000)).toBe("perk-images/Styles/7201_Precision.png");
    expect(set.runes.get(8010)).toBe("perk-images/Styles/Precision/Conqueror/Conqueror.png");
  });
});

describe("iconResolver", () => {
  const icons = iconResolver(set);

  it("builds patch-versioned URLs, except for runes", () => {
    expect(icons.item(6692)).toBe(`${DDRAGON_CDN}/16.23.1/img/item/6692.png`);
    expect(icons.spell(14)).toBe(`${DDRAGON_CDN}/16.23.1/img/spell/SummonerDot.png`);
    expect(icons.champion(62)).toBe(`${DDRAGON_CDN}/16.23.1/img/champion/MonkeyKing.png`);
    expect(icons.rune(8010)).toBe(`${DDRAGON_CDN}/img/perk-images/Styles/Precision/Conqueror/Conqueror.png`);
  });

  it("returns null for unknown IDs, missing IDs, or no icon data", () => {
    expect(icons.item(6610)).toBeNull();
    expect(icons.rune(null)).toBeNull();
    expect(iconResolver(null).item(6692)).toBeNull();
  });
});
