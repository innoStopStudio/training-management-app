import type { ReactNode } from "react";
import Link from "next/link";
import CollaboratorShell from "../../colaboradora/_components/CollaboratorShell";
import CoachShell from "./CoachShell";
import styles from "../coach-workspace.module.css";

const planning = [
  { key: "plantillas", label: "Plantillas" },
  { key: "borradores", label: "Borradores" },
  { key: "rutinas", label: "Rutinas vigentes" },
] as const;

type Area = "ejercicios" | (typeof planning)[number]["key"];

export default function CoachWorkspace({
  area,
  role,
  index = false,
  displayName,
  children,
}: {
  area: Area;
  role: "coach" | "collaborator";
  index?: boolean;
  displayName?: string;
  children: ReactNode;
}) {
  if (role === "collaborator") {
    return (
      <CollaboratorShell
        section={area === "rutinas" ? "alumnas" : undefined}
        sectionIsPage={false}
        displayName={displayName}
      >
        <div className={styles.workspace}>
          {area !== "rutinas" && (
            <Link className={styles.back} href="/colaboradora">Volver a mi panel</Link>
          )}
          {children}
        </div>
      </CollaboratorShell>
    );
  }

  return (
    <CoachShell
      currentSection={area === "ejercicios" ? "ejercicios" : "plantillas"}
      displayName="Entrenadora"
      sectionIsPage={index && (area === "ejercicios" || area === "plantillas")}
    >
      <div className={styles.workspace}>
        {area !== "ejercicios" && (
          <nav className={styles.planningNav} aria-label="Planificación">
            {planning.map(({ key, label }) => (
              <Link
                href={`/dashboard/${key}`}
                key={key}
                aria-current={area === key ? (index ? "page" : "location") : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        {children}
      </div>
    </CoachShell>
  );
}

export function WorkspaceHeading({
  title,
  description,
  eyebrow,
  action,
}: {
  title: string;
  description?: string;
  eyebrow: string;
  action?: ReactNode;
}) {
  return (
    <header className={styles.heading}>
      <div>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className={styles.muted}>{description}</p>}
      </div>
      {action}
    </header>
  );
}
