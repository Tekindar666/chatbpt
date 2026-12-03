import { useLocalStorage, writeLocalStorage } from "./local-store";
import { DEFAULT_MODEL, modelSchema, type ModelId } from "./models";

const STORAGE_KEY = "chatbpt.model";

export function useSelectedModel(): ModelId {
  return useLocalStorage(STORAGE_KEY, modelSchema).value ?? DEFAULT_MODEL;
}

export function saveSelectedModel(model: ModelId) {
  writeLocalStorage(STORAGE_KEY, model);
}
