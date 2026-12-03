"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  REGIONS, analysisResponseSchema, playerSchema, type Region,
} from "@/lib/analysis/contract";
import {
  clearProfile, formatRiotId, saveProfile, useSavedProfile, type SavedProfile,
} from "@/lib/analysis/storage";
import { useSelectedModel } from "@/lib/model-preference";
import { MODEL_LABELS } from "@/lib/models";
import { LOCALE_NAMES } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n/provider";
import { Markdown } from "../markdown";
import styles from "./page.module.css";

export default function ProfilePage() {
  const { raw, profile } = useSavedProfile();
  const { locale, t } = useI18n();

  return (
    <main className={styles.page}>
      <header>
        <h1>{t.profile.title}</h1>
        <p className={styles.muted}>{t.profile.savedNote}</p>
      </header>
      <ProfileForm key={raw ?? "empty"} saved={profile} />
      {profile && (
        <section className={styles.analysis} aria-labelledby="analysis-heading">
          <div className={styles.analysisHeader}>
            <h2 id="analysis-heading">
              {t.profile.analysis} · {formatRiotId(profile.player)}
              {profile.model && <span className={styles.muted}> · {MODEL_LABELS[profile.model]}</span>}
            </h2>
            <button type="button" className={styles.secondary} onClick={clearProfile}>
              {t.profile.clear}
            </button>
          </div>
          {profile.locale && profile.locale !== locale && (
            <p className={styles.muted}>{t.profile.otherLanguage(LOCALE_NAMES[profile.locale])}</p>
          )}
          <Markdown>{profile.analysis}</Markdown>
          <Link href="/">{t.profile.useInChat}</Link>
        </section>
      )}
    </main>
  );
}

function ProfileForm({ saved }: { saved: SavedProfile | null }) {
  const [gameName, setGameName] = useState(saved?.player.game_name ?? "");
  const [tagLine, setTagLine] = useState(saved?.player.tag_line ?? "");
  const [region, setRegion] = useState<Region>(saved?.player.region ?? "NA");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const model = useSelectedModel();
  const { locale, t } = useI18n();

  useEffect(() => () => activeRequest.current?.abort(), []);

  async function generate() {
    const result = playerSchema.safeParse({
      game_name: gameName,
      tag_line: tagLine.replace(/^#/, ""),
      region,
    });
    const player = result.success ? result.data : null;
    if (!player) {
      setError(t.profile.errors.invalidId);
      return;
    }
    if (activeRequest.current) return;

    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player, model, locale }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(130_000)]),
      });
      if (!response.ok) throw new Error("request failed");
      const result = analysisResponseSchema.safeParse(await response.json());
      if (!result.success) throw new Error("invalid reply");
      saveProfile({ player, analysis: result.data.analysis, model, locale });
    } catch {
      if (controller.signal.aborted) return;
      setError(t.profile.errors.failed);
    } finally {
      activeRequest.current = null;
      setPending(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      void generate();
    }}>
      <div className={styles.fields}>
        <label className={`${styles.field} ${styles.name}`}>
          {t.profile.gameName}
          <input
            value={gameName}
            onChange={(event) => {
              const [name, ...tag] = event.target.value.split("#");
              setGameName(name);
              if (tag.length) setTagLine(tag.join("#"));
            }}
            placeholder="Faker"
            autoComplete="off"
            spellCheck={false}
            readOnly={pending}
            required
          />
        </label>
        <label className={styles.field}>
          {t.profile.tag}
          <span className={styles.tag}>
            <span aria-hidden="true">#</span>
            <input
              value={tagLine}
              onChange={(event) => setTagLine(event.target.value.replace(/^#/, ""))}
              placeholder="KR1"
              autoComplete="off"
              spellCheck={false}
              readOnly={pending}
              required
            />
          </span>
        </label>
        <label className={styles.field}>
          {t.profile.region}
          <select
            value={region}
            onChange={(event) => setRegion(event.target.value as Region)}
            disabled={pending}
          >
            {REGIONS.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.actions}>
        <button type="submit" disabled={pending || !gameName.trim() || !tagLine.trim()}>
          {pending ? t.profile.analyzing : saved ? t.profile.regenerate : t.profile.generate}
        </button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
  );
}
