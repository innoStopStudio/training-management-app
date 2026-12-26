import type { ReactNode } from "react";
import BrandMark from "../brand/BrandMark";
import styles from "./auth.module.css";

export default function AuthShell({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return (
    <div className={styles.shell}>
      <header className={styles.brandPanel}>
        <BrandMark />
        <div className={styles.brandMessage}>
          <p className={styles.team}>Training<br />Management</p>
          <p>Organizá tus rutinas y consultá el progreso de cada entrenamiento.</p>
        </div>
        <p className={styles.brandFooter}>Acceso para alumnas y equipo de entrenamiento</p>
      </header>

      <main className={styles.main}>
        <div className={`${styles.panel}${compact ? ` ${styles.compactPanel}` : ""}`}>{children}</div>
      </main>
    </div>
  );
}
