import "server-only";
import { z } from "zod";
import { TtlCache } from "../opgg/cache";
import { DDRAGON_CDN, parseImages, parseItems, parseRunes, type IconSet } from "./icons";

const HOUR = 60 * 60_000;
const cache = new TtlCache(4);

// The cached load is shared across requests, so it uses its own timeout, not a request's signal.
async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

export function getIconSet(): Promise<IconSet> {
  return cache.get("icons", 6 * HOUR, async () => {
    const [version] = z.array(z.string()).min(1)
      .parse(await getJson("https://ddragon.leagueoflegends.com/api/versions.json"));
    const data = `${DDRAGON_CDN}/${version}/data/en_US`;
    const [items, spells, runes, champions] = await Promise.all([
      getJson(`${data}/item.json`), getJson(`${data}/summoner.json`),
      getJson(`${data}/runesReforged.json`), getJson(`${data}/champion.json`),
    ]);
    return {
      version,
      items: parseItems(items),
      spells: parseImages(spells),
      runes: parseRunes(runes),
      champions: parseImages(champions),
    };
  });
}
