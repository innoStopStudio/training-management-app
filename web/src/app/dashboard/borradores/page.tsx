import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../_components/CoachWorkspace";
import styles from "../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";

async function DraftList() {
  await connection();

  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  const { data: drafts, error } = await supabase
    .from("routine_draft")
    .select("id, routine_id, updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    return <main><p>No pudimos cargar los borradores.</p></main>;
  }

  if (!drafts?.length) {
    return (
      <CoachWorkspace area="borradores" role={role} index>
        <WorkspaceHeading eyebrow="Inicio / Planificación" title="Mis borradores" />
        <p className={styles.empty}>Todavía no hay borradores.</p>
      </CoachWorkspace>
    );
  }

  const { data: routines } = await supabase
    .from("client_routine")
    .select("id, name, client_id")
    .in("id", drafts.map((draft) => draft.routine_id));

  const { data: clients } = await supabase
    .from("client_profile")
    .select("id, first_name, last_name")
    .in(
      "id",
      [...new Set(
        (routines ?? []).map((routine) => routine.client_id)
      )]
    );

  const routineMap = new Map(
    (routines ?? []).map((routine) => [
      routine.id,
      routine,
    ])
  );

  const clientMap = new Map(
    (clients ?? []).map((client) => [
      client.id,
      `${client.first_name} ${client.last_name}`,
    ])
  );

  return (
    <CoachWorkspace area="borradores" role={role} index>
      <WorkspaceHeading
        eyebrow="Inicio / Planificación"
        title="Mis borradores"
        description="Editá rutinas para alumnas antes de publicarlas."
      />
      <ul className={styles.list} role="list">
        {drafts.map((draft) => {
          const routine = routineMap.get(draft.routine_id);
          return (
            <li key={draft.id} className={styles.card}>
              <span className={styles.badge} data-state="draft">No publicado</span>
              <div className={styles.cardHeader}>
                <div>
                  <h2>{routine?.name ?? "Rutina"}</h2>
                  <p className={styles.muted}>
                    {routine
                      ? clientMap.get(routine.client_id) ?? "Alumna no disponible"
                      : "Rutina no disponible"}
                  </p>
                </div>
                <Link className={styles.button} href={`/dashboard/borradores/${draft.id}`}>
                  Abrir borrador
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </CoachWorkspace>
  );
}

export default function DraftsPage() {
  return (
    <Suspense fallback={<LoadingState message="Cargando borradores..." />}>
      <DraftList />
    </Suspense>
  );
}
