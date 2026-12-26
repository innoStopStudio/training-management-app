import type { ReactNode } from "react";
import Link from "next/link";
import LogoutButton from "../../_components/LogoutButton";
import BrandMark from "../../_components/brand/BrandMark";
import styles from "../dashboard.module.css";

const navigation = [
  { key: "inicio", href: "/dashboard", label: "Inicio" },
  { key: "alumnas", href: "/dashboard/alumnas", label: "Alumnas" },
  { key: "ejercicios", href: "/dashboard/ejercicios", label: "Ejercicios" },
  { key: "plantillas", href: "/dashboard/plantillas", label: "Planificación" },
] as const;

type CoachSection = (typeof navigation)[number]["key"];

export function getCoachDisplayName(value: unknown): string {
  return (typeof value === "string" ? value.trim() : "") || "Entrenadora";
}

function DashboardNavigation({
  currentSection,
  sectionIsPage,
  mobile = false,
}: {
  currentSection: CoachSection;
  sectionIsPage: boolean;
  mobile?: boolean;
}) {
  return (
    <nav
      aria-label="Navegación principal"
      className={mobile ? styles.bottomNavigation : styles.sideNavigation}
    >
      {navigation.map(({ key, href, label }) => (
        <Link
          key={key}
          href={href}
          aria-current={key === currentSection ? (sectionIsPage ? "page" : "location") : undefined}
        >
          {mobile && <span className={styles.navDot} aria-hidden="true" />}
          {label}
        </Link>
      ))}
    </nav>
  );
}

export default function CoachShell({
  currentSection,
  sectionIsPage = true,
  displayName,
  children,
}: {
  currentSection: CoachSection;
  sectionIsPage?: boolean;
  displayName: string;
  children: ReactNode;
}) {
  const initial = Array.from(displayName)[0]?.toLocaleUpperCase("es-AR") ?? "E";

  return (
    <div className={styles.dashboard}>
      <aside className={styles.sidebar} aria-label="Panel de la entrenadora">
        <BrandMark compact />
        <DashboardNavigation currentSection={currentSection} sectionIsPage={sectionIsPage} />

        <div className={styles.account}>
          <div className={styles.accountIdentity}>
            <span className={styles.avatar} aria-hidden="true">{initial}</span>
            <div>
              <p className={styles.accountName}>{displayName}</p>
              <p className={styles.accountRole}>Entrenadora</p>
            </div>
          </div>
          <div className={styles.logout}><LogoutButton /></div>
        </div>
      </aside>

      <header className={styles.mobileHeader}>
        <BrandMark />
        <details className={styles.mobileMenu}>
          <summary aria-label="Menú de cuenta">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </summary>
          <div className={styles.menuPanel}>
            <p className={styles.accountName}>{displayName}</p>
            <p className={styles.accountRole}>Entrenadora</p>
            <div className={styles.logout}><LogoutButton /></div>
          </div>
        </details>
      </header>

      <main className={styles.main}>
        {children}
      </main>

      <DashboardNavigation currentSection={currentSection} sectionIsPage={sectionIsPage} mobile />
    </div>
  );
}
