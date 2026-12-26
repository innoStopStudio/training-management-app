import styles from "./training-history.module.css";

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import TrainingHistoryResults, {
  type HistoryExercise,
  type HistorySet,
} from "./TrainingHistoryResults";

type Props = {
  sessionId: string;
  backHref: string;
  expectedClientId?: string;
};

export default async function TrainingHistoryDetail({
  sessionId,
  backHref,
  expectedClientId,
}: Props) {
  const { supabase, role } = await requireActiveUser();

  if (!role) {
    return <p>Acceso restringido.</p>;
  }

  const { data: session, error: sessionError } =
    await supabase
      .from("training_session")
      .select(`
        id,
        client_id,
        routine_version_id,
        version_day_id,
        started_at,
        closed_at,
        completion,
        status
      `)
      .eq("id", sessionId)
      .eq("status", "closed")
      .maybeSingle();

  if (sessionError) {
    return <p>No pudimos cargar el historial.</p>;
  }

  if (
    !session ||
    (expectedClientId &&
      session.client_id !== expectedClientId)
  ) {
    notFound();
  }

  const { data: client } = await supabase
    .from("client_profile")
    .select("first_name, last_name")
    .eq("id", session.client_id)
    .maybeSingle();
  const clientName = client ? `${client.first_name} ${client.last_name}` : "Alumna";

  const { data: day } = await supabase
    .from("version_day")
    .select("label")
    .eq("id", session.version_day_id)
    .maybeSingle();

  const { data: version } = await supabase
    .from("routine_version")
    .select("routine_id, version_number")
    .eq("id", session.routine_version_id)
    .maybeSingle();

  if (!day || !version) {
    return <p>No pudimos recuperar la versión.</p>;
  }

  const { data: routine } = await supabase
    .from("client_routine")
    .select("name")
    .eq("id", version.routine_id)
    .maybeSingle();

  const { data: sessionExercises, error: seError } =
    await supabase
      .from("session_exercise")
      .select(`
        id,
        version_exercise_id,
        execution_status,
        position
      `)
      .eq("session_id", session.id)
      .order("position");

  if (seError || !sessionExercises?.length) {
    return <p>No pudimos cargar los ejercicios.</p>;
  }

  const { data: versionExercises, error: veError } =
    await supabase
      .from("version_exercise")
      .select(`
        id,
        exercise_name_snapshot,
        instructions_snapshot,
        tempo
      `)
      .in(
        "id",
        sessionExercises.map(
          (item) => item.version_exercise_id
        )
      );

  if (veError || !versionExercises?.length) {
    return <p>No pudimos cargar las prescripciones.</p>;
  }

  const { data: versionSets, error: setsError } =
    await supabase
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
        versionExercises.map((item) => item.id)
      )
      .order("set_number");

  const { data: results, error: resultsError } =
    await supabase
      .from("set_result")
      .select(`
        session_exercise_id,
        version_set_id,
        performed,
        actual_load,
        load_unit
      `)
      .in(
        "session_exercise_id",
        sessionExercises.map((item) => item.id)
      );

  if (setsError || resultsError || !versionSets) {
    return <p>No pudimos cargar los resultados.</p>;
  }

  const versionMap = new Map(
    versionExercises.map((item) => [
      item.id,
      item,
    ])
  );

  const resultMap = new Map(
    (results ?? []).map((result) => [
      `${result.session_exercise_id}:${result.version_set_id}`,
      result,
    ])
  );

  const exercises: HistoryExercise[] = [];

  for (const sessionExercise of sessionExercises) {
    const source = versionMap.get(
      sessionExercise.version_exercise_id
    );

    if (!source) continue;

    const sets: HistorySet[] = versionSets
      .filter(
        (set) =>
          set.version_exercise_id === source.id
      )
      .map((set) => {
        const result = resultMap.get(
          `${sessionExercise.id}:${set.id}`
        );

        const unit =
          result?.load_unit === "kg" ||
          result?.load_unit === "lb"
            ? result.load_unit
            : null;

        return {
          id: set.id,
          number: set.set_number,
          prescribedReps: set.prescribed_reps,
          rir: set.rir,
          performed: result?.performed ?? false,
          load:
            result?.actual_load == null
              ? null
              : Number(result.actual_load),
          unit,
        };
      });

    exercises.push({
      id: sessionExercise.id,
      name: source.exercise_name_snapshot,
      instructions: source.instructions_snapshot,
      tempo: source.tempo,
      executionStatus:
        sessionExercise.execution_status,
      sets,
    });
  }

  const status = session.completion === "complete" ? "complete" : session.completion === "partial" ? "partial" : "none";
  const statusText = status === "complete" ? "Completado" : status === "partial" ? "Parcial" : "No realizado";
  const fmt = (date: string) => new Date(date).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
  return (
    <div className={styles.container}>
      <Link className={styles.back} href={backHref}>← Volver al historial de entrenamientos</Link>
      <header className={styles.header}>
        <p className={styles.subtitle}>{role === "client" ? "Mi historial" : `Historial de ${clientName}`}</p>
        <h1>{routine?.name ?? "Entrenamiento"}</h1>
        <h2>{day.label}</h2>
        <span className={styles.pill} data-status={status}>{statusText}</span>
        <div className={styles.meta}>
          {role !== "client" && <p><strong>Alumna:</strong> {clientName}</p>}
          <p><strong>Inicio:</strong> {fmt(session.started_at)}</p>
          <p><strong>Finalización:</strong> {session.closed_at ? fmt(session.closed_at) : "Sin fecha"}</p>
        </div>
      </header>
      <TrainingHistoryResults exercises={exercises} />
    </div>
  );
}