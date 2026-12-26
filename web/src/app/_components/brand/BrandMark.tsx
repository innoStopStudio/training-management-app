import styles from "./BrandMark.module.css";

export default function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? `${styles.brand} ${styles.compact}` : styles.brand}>
      <span className={styles.mark} aria-hidden="true">T</span>
      <span className={styles.name}>Training Management <span>App</span></span>
    </div>
  );
}
