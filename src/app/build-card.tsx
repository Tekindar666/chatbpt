import Image from "next/image";
import type { ReactNode } from "react";
import type { BuildResponse } from "@/lib/builds/contract";
import { stack } from "@/lib/builds/stack";
import { championName, formatCount, formatPercent } from "@/lib/chat/format-response";
import { useI18n } from "@/lib/i18n/provider";
import styles from "./build-card.module.css";

type Entry = { name: string; icon: string | null };

// Names are always shown next to icons, so the images are decorative.
function Icon({ icon, size }: { icon: string | null; size: number }) {
  return icon
    ? <Image className={styles.icon} src={icon} alt="" width={size} height={size} unoptimized />
    : null;
}

function Chips({ entries, between, size = 28 }: { entries: Entry[]; between?: string; size?: number }) {
  return stack(entries).map(({ entry, count }, index) => (
    <span key={entry.name} className={styles.chip}>
      {between && index > 0 && <span className={styles.between} aria-hidden>{between}</span>}
      <Icon icon={entry.icon} size={size} />
      {count > 1 ? `${count}× ${entry.name}` : entry.name}
    </span>
  ));
}

export function BuildCard({ response }: { response: BuildResponse }) {
  const { locale, t } = useI18n();
  const { build, champion, opponent } = response;
  if (!build || !champion) return null;

  const { labels, styles: playStyles, sample } = t.reply.build;
  const advantage = build.lane_advantage === "champion" ? champion
    : build.lane_advantage === "opponent" ? opponent : null;
  const { runes, spells, starter, skill_priority: skills, core, boots } = build;
  const rows: [string, ReactNode][] = [
    [labels.advantage, advantage && championName(advantage, locale)],
    [labels.playStyle, build.play_style && (playStyles[build.play_style] ?? build.play_style)],
    [labels.runes, runes && (
      <>
        <span className={styles.group}>
          <Chips entries={[runes.primary_tree]} size={20} />
          <Chips entries={runes.primary} />
        </span>
        <span className={styles.group}>
          <Chips entries={[runes.secondary_tree]} size={20} />
          <Chips entries={runes.secondary} />
        </span>
      </>
    )],
    [labels.spells, spells && <Chips entries={spells.entries} />],
    [labels.starter, starter && <Chips entries={starter.entries} />],
    [labels.skills, skills?.entries.map((entry) => entry.name).join(" > ")],
    [labels.core, core && (
      <>
        <Chips entries={core.entries} between="→" />
        <span className={styles.sample}>
          {sample(formatCount(core.games, locale), formatPercent(core.win_rate, locale))}
        </span>
      </>
    )],
    [labels.boots, boots && <Chips entries={boots.entries} />],
    [labels.tip, build.tip],
  ];

  return (
    <div className={styles.card}>
      <p className={styles.header}>
        <Icon icon={build.portraits.champion} size={40} />
        {opponent && <Icon icon={build.portraits.opponent} size={40} />}
        <span>{response.message.replace(/[:：]$/, "")}</span>
      </p>
      <dl className={styles.rows}>
        {rows.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className={styles.row}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {response.limitations.length > 0 && (
        <p className={styles.notes}>{response.limitations.join(t.reply.sentenceSeparator)}</p>
      )}
    </div>
  );
}
