import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../_components/CoachWorkspace";
import styles from "../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";

type Props = {
  searchParams: Promise<{ created?: string }>;
};

async function TemplateList({ searchParams }: Props) {
  await connection();

  const { created } = await searchParams;
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach" && role !== "collaborator") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  const { data: templates, error } = await supabase
    .from("routine_template")
    .select("id, name, created_at, is_active")
    .order("created_at", { ascending: false });

  if (error) {
    return <main><p>No pudimos cargar las plantillas.</p></main>;
  }

  return (
    <CoachWorkspace area="plantillas" role={role} index>
      <WorkspaceHeading
        eyebrow="Inicio / Planificación"
        title="Plantillas de entrenamiento"
        description="Consultá planes reutilizables. Estas plantillas no están asignadas a alumnas. Sólo los borradores y las rutinas publicadas."
        action={role === "coach" ? (
          <Link className={styles.button} data-primary href="/dashboard/plantillas/nueva">
            + Nueva plantilla
          </Link>
        ) : undefined}
      />

      {created === "1" && <p role="status">Plantilla guardada correctamente.</p>}

      {!templates || templates.length === 0 ? (
        <p className={styles.empty}>Todavía no hay plantillas registradas.</p>
      ) : (
        <ul className={styles.list} role="list">
          {templates.map((template) => (
            <li key={template.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2>{template.name}</h2>
                  <p className={styles.muted}>{template.is_active ? "Plantilla activa" : "Plantilla inactiva"}</p>
                </div>
                <Link className={styles.button} href={`/dashboard/plantillas/${template.id}`}>
                  Ver plantilla
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </CoachWorkspace>
  );
}

export default function TemplatesPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando plantillas..." />}>
      <TemplateList {...props} />
    </Suspense>
  );
}
