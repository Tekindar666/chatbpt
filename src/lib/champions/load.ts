import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseCatalog, type Catalog } from "./catalog";

export const ALIAS_SKILL_PATH = path.join(
  process.cwd(), ".agents/skills/chinese-champion-aliases/SKILL.md",
);

let catalog: Catalog | undefined;
let aliasSkill: string | undefined;

export function getAliasSkill() {
  aliasSkill ??= readFileSync(ALIAS_SKILL_PATH, "utf8");
  return aliasSkill;
}

export function getCatalog() {
  catalog ??= parseCatalog(getAliasSkill());
  return catalog;
}
