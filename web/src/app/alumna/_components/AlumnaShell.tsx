import type { ReactNode } from "react";
import Link from "next/link";
import BrandMark from "@/app/_components/brand/BrandMark";
import LogoutButton from "@/app/_components/LogoutButton";
import styles from "../alumna.module.css";

type Section = "inicio" | "rutina" | "entrenamiento" | "historial";

export default function AlumnaShell({
  section,
  trainingHref = "/alumna/entrenar",
  isDetail = false,
  children,
}: {
  section: Section;
  trainingHref?: string;
  isDetail?: boolean;
  children: ReactNode;
}) {
  const links = [
    { id: "inicio", label: "Inicio", href: "/alumna" },
    { id: "rutina", label: "Rutina", href: "/alumna/rutina" },
    { id: "entrenamiento", label: "Entrenar", href: trainingHref },
    { id: "historial", label: "Historial", href: "/alumna/historial" },
  ];

  return (
    <div className={styles.shell}>
      <header className={styles.shellHeader}>
        <Link className={styles.brandLink} href="/alumna" aria-label="Ir al inicio de alumna">
          <BrandMark />
        </Link>
        <details className={styles.accountMenu}>
          <summary aria-label="Menú de cuenta">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </summary>
          <div className={styles.accountPanel}>
            <p className={styles.eyebrow}>Tu cuenta</p>
            <LogoutButton />
          </div>
        </details>
      </header>

      <div className={styles.shellBody}>{children}</div>

      <nav className={styles.shellNav} aria-label="Navegación de alumna">
        {links.map(({ id, label, href }) => (
          <Link
            key={id}
            href={href}
            aria-current={id === section ? (isDetail ? "location" : "page") : undefined}
          >
            <span className={styles.navDot} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
