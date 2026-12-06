"use client";

import { useActionState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { login } from "./actions";
import styles from "./page.module.css";

export default function LoginPage() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState(login, { error: false });

  return (
    <main className={styles.page}>
      <h1>{t.login.title}</h1>
      <form action={action} className={styles.form}>
        <label className={styles.field}>
          {t.login.password}
          <input type="password" name="password" autoComplete="current-password" required autoFocus />
        </label>
        {state.error && <p className={styles.error} role="alert">{t.login.wrong}</p>}
        <button type="submit" disabled={pending}>
          {pending ? t.login.submitting : t.login.submit}
        </button>
      </form>
    </main>
  );
}
