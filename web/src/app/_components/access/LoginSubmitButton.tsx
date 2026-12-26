"use client";

import { useFormStatus } from "react-dom";
import styles from "./auth.module.css";

export default function LoginSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={styles.button} disabled={pending}>
      {pending ? "Ingresando…" : "Ingresar"}
    </button>
  );
}
