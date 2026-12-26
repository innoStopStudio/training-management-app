import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./auth.module.css";
import flow from "./access-flow.module.css";

type AccessStatusProps = {
  eyebrow: string;
  title: string;
  message: string;
  icon: "mail" | "warning";
  action?: ReactNode;
  announce?: boolean;
};

export default function AccessStatus({
  eyebrow,
  title,
  message,
  icon,
  action,
  announce = false,
}: AccessStatusProps) {
  return (
    <>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <div className={flow.status}>
        <div role={announce ? "status" : undefined}>
          <span className={flow.icon} aria-hidden="true">
            <svg
              width="30"
              height="30"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {icon === "mail" ? (
                <>
                  <path d="M3 10l9-7 9 7v10H3z" />
                  <path d="M3 10h18" />
                </>
              ) : (
                <>
                  <path d="M12 5v9" />
                  <path d="M12 19h.01" strokeWidth="2.2" />
                </>
              )}
            </svg>
          </span>
          <h1 className={styles.title}>{title}</h1>
          <p className={flow.statusMessage}>{message}</p>
        </div>
        <div className={flow.statusActions}>
          {action}
          <Link href="/login" className={flow.back}>Volver a iniciar sesión</Link>
        </div>
      </div>
    </>
  );
}
