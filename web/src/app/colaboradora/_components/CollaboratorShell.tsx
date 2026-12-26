import type { ReactNode } from "react";
import Link from "next/link";
import BrandMark from "../../_components/brand/BrandMark";
import LogoutButton from "../../_components/LogoutButton";
import dashboard from "../../dashboard/dashboard.module.css";
import styles from "../colaboradora.module.css";

type Section = "inicio" | "alumnas";

const links = [
  { key: "inicio", href: "/colaboradora", label: "Inicio" },
  { key: "alumnas", href: "/colaboradora/alumnas", label: "Alumnas asignadas" },
] as const;

function Navigation({ section, sectionIsPage, mobile = false }: {
  section?: Section;
  sectionIsPage: boolean;
  mobile?: boolean;
}) {
  return (
    <nav
      className={mobile ? `${dashboard.bottomNavigation} ${styles.twoTabs}` : dashboard.sideNavigation}
      aria-label="Navegación de colaboradora"
    >
      {links.map(({ key, href, label }) => (
        <Link key={key} href={href}
          aria-current={key === section ? (sectionIsPage ? "page" : "location") : undefined}>
          {mobile && <span className={dashboard.navDot} aria-hidden="true" />}
          {label}
        </Link>
      ))}
    </nav>
  );
}

export default function CollaboratorShell({
  section, sectionIsPage = true, displayName, children,
}: {
  section?: Section;
  sectionIsPage?: boolean;
  displayName?: string;
  children: ReactNode;
}) {
  const name = displayName || "Mi cuenta";
  const initial = Array.from(displayName ?? "")[0]?.toLocaleUpperCase("es-AR") ?? "C";

  return (
    <div className={dashboard.dashboard}>
      <aside className={dashboard.sidebar} aria-label="Panel de colaboradora">
        <BrandMark compact />
        <Navigation section={section} sectionIsPage={sectionIsPage} />
        <div className={dashboard.account}>
          <div className={dashboard.accountIdentity}>
            <span className={dashboard.avatar} aria-hidden="true">{initial}</span>
            <div>
              <p className={dashboard.accountName}>{name}</p>
              <p className={dashboard.accountRole}>Colaboradora</p>
            </div>
          </div>
          <div className={dashboard.logout}><LogoutButton /></div>
        </div>
      </aside>
      <header className={dashboard.mobileHeader}>
        <BrandMark />
        <details className={dashboard.mobileMenu}>
          <summary aria-label="Menú de cuenta">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </summary>
          <div className={dashboard.menuPanel}>
            <p className={dashboard.accountName}>{name}</p>
            <p className={dashboard.accountRole}>Colaboradora</p>
            <div className={dashboard.logout}><LogoutButton /></div>
          </div>
        </details>
      </header>
      <main className={dashboard.main}>{children}</main>
      <Navigation section={section} sectionIsPage={sectionIsPage} mobile />
    </div>
  );
}
