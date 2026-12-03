export type Champion = {
  id: number;
  name: string;
  opggKey: string;
  zhName: string;
  aliases: string[];
};

export type Catalog = {
  champions: Champion[];
  byId: Map<number, Champion>;
  byName: Map<string, Champion>;
  aliasIndex: Map<string, Set<number>>;
};

export function toOpggKey(name: string) {
  return name.toUpperCase().replace(/[.'’]/g, "").replace(/&/g, " ").trim().replace(/\s+/g, "_");
}

const normalize = (text: string) => text.trim().toLowerCase();

export function parseCatalog(markdown: string): Catalog {
  const champions = markdown.split("\n")
    .filter((line) => /^\|\s*\d+\s*\|/.test(line))
    .map((line): Champion => {
      const [id, name, internalKey, officialName, title, aliases] = line.split("|")
        .slice(1, -1).map((cell) => cell.trim());
      const names = [name, internalKey, officialName, title,
        ...aliases.split("、").map((alias) => alias.trim())];
      return {
        id: Number(id),
        name,
        opggKey: toOpggKey(name),
        zhName: title,
        aliases: [...new Set(names.filter((alias) => alias && alias !== "—"))],
      };
    });

  const aliasIndex = new Map<string, Set<number>>();
  for (const champion of champions) {
    for (const alias of champion.aliases) {
      const key = normalize(alias);
      aliasIndex.set(key, (aliasIndex.get(key) ?? new Set()).add(champion.id));
    }
  }

  return {
    champions,
    byId: new Map(champions.map((champion) => [champion.id, champion])),
    byName: new Map(champions.map((champion) => [normalize(champion.name), champion])),
    aliasIndex,
  };
}

export function findByName(catalog: Catalog, name: string) {
  return catalog.byName.get(normalize(name));
}
