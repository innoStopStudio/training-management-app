import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../_components/CoachWorkspace";
import styles from "../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";

type Props = {
  searchParams: Promise<{
    q?: string;
    created?: string;
    updated?: string;
  }>;
};

async function ExerciseList({ searchParams }: Props) {
  await connection();

  const { q = "", created, updated } = await searchParams;
  const search = q.trim().slice(0, 80);

  const { supabase, role } = await requireActiveUser();

  if (role !== "coach" && role !== "collaborator") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  let query = supabase
    .from("exercise")
    .select("id, name, instructions, demo_url, is_active")
    .order("name", { ascending: true });

  if (search) {
    const escaped = search.replace(/[\\%_]/g, "\\$&");
    query = query.ilike("name", `%${escaped}%`);
  }

  const { data: exercises, error } = await query;

  if (error) {
    return <main><p>No pudimos cargar la biblioteca.</p></main>;
  }

  return (
    <CoachWorkspace area="ejercicios" role={role} index>
      <WorkspaceHeading
        eyebrow="Inicio / Ejercicios"
        title="Biblioteca de ejercicios"
        description="Consultá las indicaciones y demostraciones de ejercicios en la biblioteca."
        action={role === "coach" ? (
          <Link className={styles.button} data-primary href="/dashboard/ejercicios/nuevo">
            + Nuevo ejercicio
          </Link>
        ) : undefined}
      />

      {created === "1" && <p role="status">Ejercicio creado correctamente.</p>}
      {updated === "1" && <p role="status">Ejercicio actualizado correctamente.</p>}

      <form method="get" className={styles.search}>
        <div>
          <label htmlFor="q">Buscar por nombre</label>
          <input id="q" name="q" defaultValue={search} placeholder="Ej.: sentadilla" />
        </div>
        <button type="submit">Buscar</button>
      </form>

      {!exercises || exercises.length === 0 ? (
        <p className={styles.empty}>No encontramos ejercicios.</p>
      ) : (
        <ul className={styles.exerciseList} role="list">
          {exercises.map((exercise) => (
            <li key={exercise.id} className={`${styles.card} ${styles.exerciseCard}`}>
              <div className={`${styles.cardHeader} ${styles.exerciseCardHeader}`}>
                <h2>{exercise.name}</h2>
                <span className={styles.badge}>{exercise.is_active ? "Activo" : "Inactivo"}</span>
              </div>
              <p className={styles.instructions}>{exercise.instructions}</p>
              <div className={`${styles.actions} ${styles.exerciseActions}`}>
                <Link className={styles.button} href={`/dashboard/ejercicios/${exercise.id}`}>
                  Ver ejercicio
                </Link>
                {role === "coach" && (
                  <Link className={styles.button} href={`/dashboard/ejercicios/${exercise.id}/editar`}>
                    Editar ejercicio
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </CoachWorkspace>
  );
}

export default function ExercisePage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando biblioteca..." />}>
      <ExerciseList {...props} />
    </Suspense>
  );
}
