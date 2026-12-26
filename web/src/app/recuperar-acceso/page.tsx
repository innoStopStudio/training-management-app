"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import AccessStatus from "../_components/access/AccessStatus";
import AuthShell from "../_components/access/AuthShell";
import styles from "../_components/access/auth.module.css";
import flow from "../_components/access/access-flow.module.css";
import { requestPasswordReset, type RecoveryState } from "./actions";

const initialState: RecoveryState = { notice: "", error: "" };

function RecoveryContent({ onRetry }: { onRetry: () => void }) {
  const [state, action, pending] = useActionState(requestPasswordReset, initialState);

  if (state.notice && !state.error) {
    return (
      <AccessStatus
        eyebrow="Recuperar acceso"
        title="Revisá tu correo"
        message="Si hay una cuenta asociada a ese correo, te enviaremos las instrucciones para recuperar tu acceso."
        icon="mail"
        announce
        action={
          <button className={styles.button} type="button" data-primary onClick={onRetry}>
            Solicitar otro enlace
          </button>
        }
      />
    );
  }

  return (
    <>
      <p className={styles.eyebrow}>Acceso a tu cuenta</p>
      <h1 className={styles.title}>Recuperar acceso</h1>
      <p className={styles.intro}>
        Ingresá tu correo y, si tu cuenta está registrada,  te enviaremos las instrucciones para recuperar el acceso.
      </p>

      <form className={flow.form} action={action} aria-busy={pending}>
        <div className={styles.field}>
          <label htmlFor="recovery-email">Correo electrónico</label>
          <input
            className={styles.input}
            id="recovery-email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="alumna@example.com"
            required
            maxLength={254}
          />
        </div>

        {state.error && <p className={styles.error} role="alert">{state.error}</p>}

        <button className={styles.button} disabled={pending} type="submit">
          {pending ? "Enviando…" : "Enviar instrucciones"}
        </button>
      </form>

      <p className={flow.footer}>
        <Link className={flow.back} href="/login">Volver a iniciar sesión</Link>
      </p>
    </>
  );
}

export default function RecoveryPage() {
  const [attempt, setAttempt] = useState(0);

  return (
    <AuthShell>
      <RecoveryContent key={attempt} onRetry={() => setAttempt((current) => current + 1)} />
    </AuthShell>
  );
}
