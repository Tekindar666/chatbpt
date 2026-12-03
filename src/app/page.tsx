"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  MAX_ASSISTANT_MESSAGE_LENGTH, MAX_CHAT_MESSAGES, MAX_USER_MESSAGE_LENGTH,
  agentResponseSchema, type AgentResponse, type ChatMessage,
} from "@/lib/agent/contract";
import { formatResponse } from "@/lib/chat/format-response";
import { formatRiotId, useSavedProfile } from "@/lib/analysis/storage";
import { useSelectedModel } from "@/lib/model-preference";
import { MODEL_LABELS, type ModelId } from "@/lib/models";
import { useI18n } from "@/lib/i18n/provider";
import { BuildCard } from "./build-card";
import { Markdown } from "./markdown";
import styles from "./page.module.css";

type DisplayedMessage = ChatMessage & {
  id: number;
  model?: ModelId;
  /** Kept for rich rendering; `content` stays the plain text sent back as context. */
  response?: AgentResponse;
  summary?: { status: "loading" } | { status: "done"; text: string };
};

export default function Home() {
  const { profile } = useSavedProfile();
  const player = profile?.player;
  const model = useSelectedModel();
  const { locale, t } = useI18n();
  const [messages, setMessages] = useState<DisplayedMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const summaries = useRef(new Set<AbortController>());
  const nextId = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const playerKey = player ? JSON.stringify(player) : null;

  useEffect(() => {
    const pending = summaries.current;
    return () => {
      activeRequest.current?.abort();
      pending.forEach((controller) => controller.abort());
    };
  }, []);
  useEffect(() => {
    if (!playerKey) return;
    void fetch("/api/warm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ player: JSON.parse(playerKey) }),
    }).catch(() => {});
  }, [playerKey]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending, error]);

  async function sendMessage() {
    const content = draft.trim();
    if (!content || content.length > MAX_USER_MESSAGE_LENGTH || activeRequest.current) return;

    const userMessage: DisplayedMessage = { id: nextId.current++, role: "user", content };
    const conversation = [...messages, userMessage];
    const controller = new AbortController();
    activeRequest.current = controller;
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.slice(-MAX_CHAT_MESSAGES)
            .map(({ role, content }) => ({ role, content })),
          ...(player && { player }),
          model,
          locale,
        }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(130_000)]),
      });
      if (!response.ok) {
        throw new Error(response.status === 400
          ? t.chat.errors.invalidInput
          : t.chat.errors.server);
      }

      const result = agentResponseSchema.safeParse(await response.json());
      if (!result.success) throw new Error(t.chat.errors.invalidReply);
      const id = nextId.current++;
      const summarize = result.data.status === "ok" && result.data.type !== "build_recommendation";
      setMessages((current) => [...current, {
        id,
        role: "assistant",
        model,
        content: formatResponse(result.data, locale).slice(0, MAX_ASSISTANT_MESSAGE_LENGTH),
        response: result.data,
        ...(summarize && { summary: { status: "loading" as const } }),
      }]);
      if (summarize) void loadSummary(id, result.data);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setMessages((current) => current.filter((message) => message.id !== userMessage.id));
      setDraft(content);
      setError(cause instanceof Error && cause.name === "TimeoutError"
        ? t.chat.errors.timeout
        : cause instanceof Error && cause.name === "Error"
          ? cause.message : t.chat.errors.network);
    } finally {
      activeRequest.current = null;
      setPending(false);
    }
  }

  async function loadSummary(id: number, response: unknown) {
    const controller = new AbortController();
    summaries.current.add(controller);
    const update = (summary: DisplayedMessage["summary"]) => setMessages((current) =>
      current.map((message) => message.id === id ? { ...message, summary } : message));
    try {
      const reply = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response, locale, model }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(40_000)]),
      });
      const data: unknown = reply.ok ? await reply.json() : null;
      const text = data && typeof data === "object" && "summary" in data && typeof data.summary === "string"
        ? data.summary
        : null;
      update(text ? { status: "done", text } : undefined);
    } catch {
      if (!controller.signal.aborted) update(undefined);
    } finally {
      summaries.current.delete(controller);
    }
  }

  function newChat() {
    summaries.current.forEach((controller) => controller.abort());
    setMessages([]);
    setError("");
  }

  return (
    <main className={styles.chat}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <h1>{t.chat.title}</h1>
          <button
            type="button"
            className={styles.secondary}
            onClick={newChat}
            disabled={pending || !messages.length}
          >
            {t.chat.newChat}
          </button>
        </div>
        <p>{t.chat.ephemeral}</p>
        <p>
          {player
            ? <>{t.chat.playingAs} {formatRiotId(player)} · <Link href="/profile">{t.chat.change}</Link></>
            : <>{t.chat.noRiotId} <Link href="/profile">{t.chat.setRiotId}</Link>{t.chat.orInclude}</>}
        </p>
      </header>

      <section className={styles.exchange} aria-label={t.chat.conversation}>
        {!messages.length && (
          <div className={styles.hint}>
            <p>{t.chat.hint}</p>
            <p className={styles.examplesTitle}>{t.chat.examplesTitle}</p>
            <ul className={styles.examples}>
              {t.chat.examples.map((example) => <li key={example}>{example}</li>)}
            </ul>
          </div>
        )}
        <div className={styles.messages} aria-live="polite">
          {messages.map((message) => (
            <article
              key={message.id}
              className={message.role === "user" ? styles.user : styles.reply}
            >
              <h2>
                {message.role === "user" ? t.chat.you : t.chat.assistant}
                {message.model && <span className={styles.model}> · {MODEL_LABELS[message.model]}</span>}
              </h2>
              {message.summary?.status === "loading" && (
                <p className={styles.summaryPending}>{t.chat.summarizing}</p>
              )}
              {message.summary?.status === "done" && (
                <p className={styles.summary}>{message.summary.text}</p>
              )}
              {message.role === "user"
                ? <p>{message.content}</p>
                : message.response?.type === "build_recommendation" && message.response.build
                  ? <BuildCard response={message.response} />
                  : <Markdown>{message.content}</Markdown>}
            </article>
          ))}
          {pending && <p role="status">{t.chat.thinking}</p>}
        </div>
        {error && (
          <p role="alert" className={styles.error}>
            {error} {t.chat.resend}
          </p>
        )}
      </section>

      <form className={styles.composer} onSubmit={(event) => {
        event.preventDefault();
        void sendMessage();
      }}>
        <label htmlFor="message">{t.chat.messageLabel}</label>
        <textarea
          id="message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey &&
                !event.nativeEvent.isComposing && event.keyCode !== 229) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          maxLength={MAX_USER_MESSAGE_LENGTH}
          readOnly={pending}
          rows={3}
          placeholder={messages.length ? t.chat.followUpPlaceholder : t.chat.placeholder}
          aria-describedby="message-help"
        />
        <div className={styles.actions}>
          <p id="message-help">{t.chat.help(MAX_CHAT_MESSAGES)}</p>
          <button type="submit" disabled={pending || !draft.trim()}>
            {pending ? t.chat.sending : t.chat.send}
          </button>
        </div>
      </form>
      <div ref={end} />
    </main>
  );
}
