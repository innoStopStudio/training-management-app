import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../../_components/CoachWorkspace";
import styles from "../../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { assignmentForClient, collaboratorName } from "../../../colaboradora/_components/access";
import { requireActiveUser } from "@/lib/auth/active-user";

type Props = {
  params: Promise<{ id: string }>;
};

async function VersionContent({ params }: Props) {
  await connection();

  const { id } = await params;
  const { supabase, role, userId } = await requireActiveUser();

  if (role !== "coach" && role !== "collaborator") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  const { data: version, error } = await supabase
    .from("routine_version")
    .select(`
      id,
      routine_id,
      version_number,
      published_at,
      valid_to
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return <main><p>No pudimos cargar la versión de esta rutina.</p></main>;
  }

  if (!version) notFound();

  const { data: routine } = await supabase
    .from("client_routine")
    .select("id, name, client_id")
    .eq("id", version.routine_id)
    .maybeSingle();

  if (!routine) notFound();

  let displayName: string | undefined;
  if (role === "collaborator") {
    const { data: assignment, error: assignmentError } = await assignmentForClient(supabase, userId, routine.client_id);
    if (assignmentError || !assignment) notFound();
    displayName = await collaboratorName(supabase, userId);
  }

  const { data: client } = await supabase
    .from("client_profile")
    .select("first_name, last_name")
    .eq("id", routine.client_id)
    .maybeSingle();

  const { data: days, error: daysError } = await supabase
    .from("version_day")
    .select("id, label, position")
    .eq("routine_version_id", version.id)
    .order("position");

  if (daysError || !days?.length) {
    return <main><p>No pudimos cargar los días de entrenamiento.</p></main>;
  }

  const { data: exercises, error: exercisesError } =
    await supabase
      .from("version_exercise")
      .select(`
        id,
        version_day_id,
        exercise_name_snapshot,
        instructions_snapshot,
        demo_url_snapshot,
        position,
        tempo
      `)
      .in("version_day_id", days.map((day) => day.id))
      .order("position");

  if (exercisesError || !exercises?.length) {
    return <main><p>No pudimos cargar los ejercicios.</p></main>;
  }

  const { data: sets, error: setsError } = await supabase
    .from("version_set")
    .select(`
      id,
      version_exercise_id,
      set_number,
      prescribed_reps,
      rir
    `)
    .in(
      "version_exercise_id",
      exercises.map((exercise) => exercise.id)
    )
    .order("set_number");

  if (setsError || !sets) {
    return <main><p>No pudimos cargar las series.</p></main>;
  }

  return (
    <CoachWorkspace area="rutinas" role={role} displayName={displayName}>
      <Link className={styles.back}
        href={role === "collaborator" ? `/colaboradora/alumnas/${routine.client_id}` : "/dashboard/rutinas"}>
        {role === "collaborator" ? "Volver a la ficha" : "Volver a rutinas vigentes"}
      </Link>

      <WorkspaceHeading
        eyebrow={role === "collaborator" ? "Inicio / Alumnas asignadas / Rutina" : "Inicio / Planificación / Rutinas"}
        title={routine.name}
        description="Consultá los ejercicios y las series de esta versión publicada."
      />
      <section className={styles.panel} aria-label="Datos de publicación">
        <span className={styles.badge} data-state="published">
          {version.valid_to === null ? "Publicada · Vigente" : "Publicada · Histórica"}
        </span>
        <div className={styles.detailMeta}>
          <p>Alumna: {client ? `${client.first_name} ${client.last_name}` : "No disponible"}</p>
          <p>Versión: {version.version_number}</p>
          <p>
            Publicada: {new Date(version.published_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}
          </p>
        </div>
      </section>

      {days.map((day) => (
        <section key={day.id} className={styles.day}>
          <h2>{day.label}</h2>

          {exercises
            .filter((item) => item.version_day_id === day.id)
            .map((item) => (
              <article
                key={item.id}
                className={styles.card}
              >
                <h3>
                  {item.position}.{" "}
                  {item.exercise_name_snapshot}
                </h3>

                <p className={styles.instructions}>{item.instructions_snapshot}</p>
                <p>Tempo: {item.tempo}</p>

                {item.demo_url_snapshot && (
                  <p>
                    <a
                      href={item.demo_url_snapshot}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ver demostración
                    </a>
                  </p>
                )}

                <ol>
                  {sets
                    .filter(
                      (set) =>
                        set.version_exercise_id === item.id
                    )
                    .map((set) => (
                      <li key={set.id}>
                        {set.prescribed_reps} repeticiones
                        {set.rir !== null
                          ? ` — RIR ${set.rir}`
                          : " — Sin RIR"}
                      </li>
                    ))}
                </ol>
              </article>
            ))}
        </section>
      ))}
    </CoachWorkspace>
  );
}

export default function VersionPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando rutina..." />}>
      <VersionContent {...props} />
    </Suspense>
  );
}
