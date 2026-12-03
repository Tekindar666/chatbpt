import type { Locale } from "../i18n/locales";

const SPELLS: Record<number, Record<Locale, string>> = {
  1: { en: "Cleanse", "zh-CN": "净化" },
  3: { en: "Exhaust", "zh-CN": "虚弱" },
  4: { en: "Flash", "zh-CN": "闪现" },
  6: { en: "Ghost", "zh-CN": "幽灵疾步" },
  7: { en: "Heal", "zh-CN": "治疗术" },
  11: { en: "Smite", "zh-CN": "惩戒" },
  12: { en: "Teleport", "zh-CN": "传送" },
  14: { en: "Ignite", "zh-CN": "引燃" },
  21: { en: "Barrier", "zh-CN": "屏障" },
};

/** `lol_get_champion_analysis` returns summoner spell IDs where other tools return names. */
export const spellName = (id: number, locale: Locale) => SPELLS[id]?.[locale] ?? `#${id}`;
