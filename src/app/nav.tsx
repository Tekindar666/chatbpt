"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LOCALES, LOCALE_COOKIE, LOCALE_NAMES, localeSchema } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n/provider";
import { saveSelectedModel, useSelectedModel } from "@/lib/model-preference";
import { MODEL_IDS, MODEL_LABELS, modelSchema } from "@/lib/models";
import styles from "./nav.module.css";

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const model = useSelectedModel();
  const { locale, t } = useI18n();
  const links = [
    { href: "/", label: t.nav.chat },
    { href: "/profile", label: t.nav.profile },
  ];

  if (pathname === "/login") return null;

  return (
    <nav className={styles.nav} aria-label="Main">
      <span className={styles.brand}>chatbpt</span>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? "page" : undefined}
        >
          {link.label}
        </Link>
      ))}
      <select
        aria-label={t.nav.model}
        className={styles.select}
        value={model}
        onChange={(event) => {
          const next = modelSchema.safeParse(event.target.value);
          if (next.success) saveSelectedModel(next.data);
        }}
      >
        {MODEL_IDS.map((id) => <option key={id} value={id}>{MODEL_LABELS[id]}</option>)}
      </select>
      <select
        aria-label={t.nav.language}
        className={styles.select}
        value={locale}
        onChange={(event) => {
          const next = localeSchema.safeParse(event.target.value);
          if (!next.success) return;
          document.cookie = `${LOCALE_COOKIE}=${next.data}; path=/; max-age=31536000; samesite=lax`;
          router.refresh();
        }}
      >
        {LOCALES.map((code) => <option key={code} value={code}>{LOCALE_NAMES[code]}</option>)}
      </select>
    </nav>
  );
}
