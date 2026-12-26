import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../_components/CoachWorkspace";
import styles from "../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";

async function RoutinesContent() {
  await connection();

  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    return <main><p>Acceso restringido.</p></main>;
  }

  const { data: routines, error } = await supabase
    .from("client_routine")
    .select("id, name, client_id")
    .eq("is_current", true);

  if (error) {
    return <main><p>No pudimos cargar las rutinas.</p></main>;
  }

  if (!routines?.length) {
    return (
      <CoachWorkspace area="rutinas" role={role} index>
        <WorkspaceHeading eyebrow="Inicio / Planificación" title="Rutinas vigentes" />
        <p className={styles.empty}>Todavía no hay rutinas publicadas.</p>
      </CoachWorkspace>
    );
  }

  const { data: versions, error: versionsError } =
    await supabase
      .from("routine_version")
      .select("id, routine_id, version_number")
      .in("routine_id", routines.map((r) => r.id))
      .is("valid_to", null);

  const { data: clients, error: clientsError } =
    await supabase
      .from("client_profile")
      .select("id, first_name, last_name")
      .in(
        "id",
        [...new Set(routines.map((r) => r.client_id))]
      );

  if (versionsError || clientsError) {
    return <main><p>No pudimos cargar los detalles.</p></main>;
  }

  const names = new Map(
    (clients ?? []).map((client) => [
      client.id,
      `${client.first_name} ${client.last_name}`,
    ])
  );

  return (
    <CoachWorkspace area="rutinas" role={role} index>
      <WorkspaceHeading
        eyebrow="Inicio / Planificación"
        title="Rutinas vigentes"
        description="Consultá la versión publicada para cada alumna."
      />
      <ul className={styles.list} role="list">
        {routines.map((routine) => {
          const version = versions?.find((v) => v.routine_id === routine.id);
          return (
            <li key={routine.id} className={styles.card}>
              {version && (
                <span className={styles.badge} data-state="published">
                  Publicada · Versión {version.version_number}
                </span>
              )}
              <div className={styles.cardHeader}>
                <div>
                  <h2>{routine.name}</h2>
                  <p className={styles.muted}>
                    {names.get(routine.client_id) ?? "Alumna no disponible"}
                  </p>
                </div>
                {version ? (
                  <Link className={styles.button} href={`/dashboard/rutinas/${version.id}`}>
                    Ver rutina
                  </Link>
                ) : <span className={styles.muted}>Sin versión disponible</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </CoachWorkspace>
  );
}

export default function RoutinesPage() {
  return (
    <Suspense fallback={<LoadingState message="Cargando rutinas..." />}>
      <RoutinesContent />
    </Suspense>
  );
}
