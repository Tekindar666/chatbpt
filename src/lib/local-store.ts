import { useSyncExternalStore } from "react";
import type { z } from "zod";

const changeEvent = (key: string) => `chatbpt:storage:${key}`;

function read(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse<T>(raw: string | null, schema: z.ZodType<T>): T | null {
  if (!raw) return null;
  try {
    const result = schema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function useLocalStorage<T>(key: string, schema: z.ZodType<T>) {
  const raw = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("storage", onChange);
      window.addEventListener(changeEvent(key), onChange);
      return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(changeEvent(key), onChange);
      };
    },
    () => read(key),
    () => null,
  );
  return { raw, value: parse(raw, schema) };
}

export function writeLocalStorage(key: string, value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event(changeEvent(key)));
}

export function removeLocalStorage(key: string) {
  window.localStorage.removeItem(key);
  window.dispatchEvent(new Event(changeEvent(key)));
}
