"use client";

import { useActionState } from "react";
import PasswordField from "../_components/access/PasswordField";
import styles from "../_components/access/auth.module.css";
import flow from "../_components/access/access-flow.module.css";
import { setNewPassword, type PasswordState } from "./actions";

const initialState: PasswordState = { error: "" };

export default function SetPasswordForm({
  isInvitation,
  invitationEmail,
}: {
  isInvitation: boolean;
  invitationEmail: string | null;
}) {
  const [state, action, pending] = useActionState(setNewPassword, initialState);

  return (
    <form className={flow.form} action={action} aria-busy={pending}>
      {invitationEmail && (
        <div className={styles.field}>
          <span>Mail de invitación</span>
          <p className={flow.emailValue}>{invitationEmail}</p>
        </div>
      )}

      <p id="password-rules" className={flow.hint}>Usá más de 12 caracteres.</p>

      <PasswordField
        id="set-password"
        name="password"
        label={isInvitation ? "Contraseña" : "Contraseña nueva"}
        autoComplete="new-password"
        minLength={12}
        maxLength={72}
        describedBy="password-rules"
        placeholder={isInvitation ? "Creá una contraseña" : "Ingresá una contraseña nueva"}
      />
      <PasswordField
        id="set-password-repeat"
        name="repeat"
        label="Repetir contraseña"
        autoComplete="new-password"
        minLength={12}
        maxLength={72}
        describedBy="password-rules"
        placeholder="Repetí tu contraseña"
      />

      {state.error && <p className={styles.error} role="alert">{state.error}</p>}

      <button className={styles.button} disabled={pending} type="submit">
        {pending ? "Actualizando…" : isInvitation ? "Activar cuenta" : "Guardar contraseña"}
      </button>
    </form>
  );
}
