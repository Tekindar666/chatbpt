import { z } from "zod";
import { removeLocalStorage, useLocalStorage, writeLocalStorage } from "../local-store";
import { modelSchema } from "../models";
import { localeSchema } from "../i18n/locales";
import { playerSchema, type Player } from "./contract";

const STORAGE_KEY = "chatbpt.profile";

const savedProfileSchema = z.strictObject({
  player: playerSchema,
  analysis: z.string().trim().min(1),
  model: modelSchema.optional(),
  locale: localeSchema.optional(),
});

export type SavedProfile = z.infer<typeof savedProfileSchema>;

export function useSavedProfile() {
  const { raw, value } = useLocalStorage(STORAGE_KEY, savedProfileSchema);
  return { raw, profile: value };
}

export function saveProfile(profile: SavedProfile) {
  writeLocalStorage(STORAGE_KEY, profile);
}

export function clearProfile() {
  removeLocalStorage(STORAGE_KEY);
}

export function formatRiotId(player: Player) {
  return `${player.game_name}#${player.tag_line} (${player.region})`;
}
