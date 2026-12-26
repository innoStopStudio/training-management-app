import LoadingState from "@/app/_components/LoadingState";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import TrainingEditor from "../_components/TrainingEditor";
import AlumnaShell from "../../_components/AlumnaShell";
import styles from "../../alumna.module.css";

type Props = PageProps<"/alumna/entrenamiento/[id]">;

async function TrainingContent({ params, searchParams }: Props) {
  await connection();

  const { id } = await params;
  const { closed } = await searchParams;
  const { supabase, role, userId } = await requireActiveUser();

  if (role !== "client") {
    return <main className={styles.feedback}><p>Acceso restringido.</p></main>;
  }

  // RLS permite consultar únicamente sesiones propias.
  const { data: session, error: sessionError } = await supabase
    .from("training_session")
    .select(`
      id,
      version_day_id,
      routine_version_id,
      started_at,
      status,
      completion
    `)
    .eq("id", id)
    .maybeSingle();

  if (sessionError) {
    return <main className={styles.feedback}><p>No pudimos cargar el entrenamiento.</p></main>;
  }

  if (!session) notFound();

  const { data: day, error: dayError } = await supabase
    .from("version_day")
    .select("label")
    .eq("id", session.version_day_id)
    .maybeSingle();

  const { data: version, error: versionError } = await supabase
    .from("routine_version")
    .select("version_number")
    .eq("id", session.routine_version_id)
    .maybeSingle();

  const { data: exercises, error: exercisesError } = await supabase
    .from("version_exercise")
    .select(`
      id,
      exercise_name_snapshot,
      instructions_snapshot,
      demo_url_snapshot,
      tempo,
      position
    `)
    .eq("version_day_id", session.version_day_id)
    .order("position");

  if (
    dayError ||
    versionError ||
    exercisesError ||
    !day ||
    !version ||
    !exercises?.length
  ) {
    return <main className={styles.feedback}><p>No pudimos cargar los ejercicios.</p></main>;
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
    .in("version_exercise_id", exercises.map((exercise) => exercise.id))
    .order("set_number");

  const { data: sessionExercises, error: seError } = await supabase
    .from("session_exercise")
    .select("id, version_exercise_id")
    .eq("session_id", session.id);

  if (setsError || seError || !sets?.length || !sessionExercises?.length) {
    return <main className={styles.feedback}><p>No pudimos preparar las series.</p></main>;
  }

  const { data: results, error: resultsError } = await supabase
    .from("set_result")
    .select(`
      version_set_id,
      session_exercise_id,
      performed,
      actual_load,
      load_unit,
      revision
    `)
    .in("session_exercise_id", sessionExercises.map((item) => item.id));

  if (resultsError) {
    return <main className={styles.feedback}><p>No pudimos cargar los resultados.</p></main>;
  }

  const resultsBySet = new Map(
    (results ?? []).map((result) => [result.version_set_id, result])
  );

  const editorExercises = exercises.map((exercise) => ({
    id: exercise.id,
    name: exercise.exercise_name_snapshot,
    instructions: exercise.instructions_snapshot,
    tempo: exercise.tempo,
    demoUrl: exercise.demo_url_snapshot,
    sets: sets
      .filter((set) => set.version_exercise_id === exercise.id)
      .map((set) => {
        const result = resultsBySet.get(set.id);

        return {
          id: set.id,
          number: set.set_number,
          reps: set.prescribed_reps,
          rir: set.rir,
          performed: result?.performed ?? false,
          load: result?.actual_load == null ? "" : String(result.actual_load),
          unit: (result?.load_unit === "lb" ? "lb" : "kg") as "kg" | "lb",
          revision: result?.revision ?? 0,
        };
      }),
  }));

  const isOpen = session.status === "open";
  const isClosed = session.status === "closed";
  const startDate = new Date(session.started_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });

  return (
    <AlumnaShell
      section="entrenamiento"
      isDetail
      trainingHref={isOpen ? `/alumna/entrenamiento/${session.id}#registro-${session.id}` : undefined}
    >
      <main className={styles.content}>
        <Link className={styles.back} href="/alumna">← Volver a Mi entrenamiento</Link>

        <header className={styles.pageHeader}>
          <p className={styles.eyebrow}>Entrenamiento</p>
          <h1 className={styles.title}>{day.label}</h1>
          <div className={styles.badgeRow}>
            <span className={styles.badge} data-tone={isOpen ? "good" : undefined}>
              {isOpen ? "En curso" : "Cerrado"}
            </span>

          </div>
          <p className={styles.muted}>Iniciado: {startDate}</p>
        </header>

        {isClosed && (
          <section className={styles.notice} data-tone="good" role="status">
            <h2 className={styles.sectionTitle}>Entrenamiento finalizado</h2>
            <span className={styles.statusPill} data-tone={session.completion === "complete" ? "good" : session.completion === "partial" ? "warning" : undefined}>
              {session.completion === "complete" ? "Completado" : session.completion === "partial" ? "Parcial" : "No realizado"}
            </span>
            <p>Podés consultar los resultados, pero no modificarlos.</p>
            {closed === "1" && <p>El cierre fue confirmado y los resultados quedaron guardados.</p>}
            <div className={styles.actions}>
              <Link className={styles.button} data-primary="true" href="/alumna/historial">
                Ver mi historial
              </Link>
            </div>
          </section>
        )}

        <TrainingEditor
          key={session.id}
          sessionId={session.id}
          userId={userId}
          exercises={editorExercises}
          readOnly={!isOpen}
        />
      </main>
    </AlumnaShell>
  );
}

export default function TrainingPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando entrenamiento…" />}>
      <TrainingContent {...props} />
    </Suspense>
  );
}