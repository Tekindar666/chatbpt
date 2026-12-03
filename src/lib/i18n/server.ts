import "server-only";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, localeSchema, matchLocale, type Locale } from "./locales";

export async function getLocale(): Promise<Locale> {
  const saved = localeSchema.safeParse((await cookies()).get(LOCALE_COOKIE)?.value);
  if (saved.success) return saved.data;
  return matchLocale((await headers()).get("accept-language"));
}
