import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import LoadingState from "@/app/_components/LoadingState";
import AlumnaShell from "../_components/AlumnaShell";
import styles from "../alumna.module.css";
import previewStyles from "./entrenar.module.css";
import { startTrainingDay } from "../actions";
import { argentinaWeek } from "@/lib/training/argentina-week";

async function TrainingPicker() {
  await connection();
  const { supabase, role, userId } = await requireActiveUser();
  if (role !== "client") return <main className={styles.feedback}>Acceso restringido.</main>;
  const { data: client } = await supabase.from("client_profile").select("id").eq("account_id", userId).maybeSingle();
  if (!client) return <AlumnaShell section="entrenamiento"><p>No encontramos tu ficha.</p></AlumnaShell>;
  const { data: routine } = await supabase.from("client_routine").select("id, name").eq("client_id", client.id).eq("is_current", true).maybeSingle();
  if (!routine) return <AlumnaShell section="entrenamiento"><main className={styles.content}><h1 className={styles.title}>Entrenar</h1><p>Todavía no tenés una rutina publicada.</p></main></AlumnaShell>;
  const { data: version } = await supabase.from("routine_version").select("id").eq("routine_id", routine.id).is("valid_to", null).maybeSingle();
  if (!version) return <AlumnaShell section="entrenamiento"><p>No pudimos cargar el plan.</p></AlumnaShell>;
  const { data: days, error: daysError } = await supabase.from("version_day").select("id, label, position").eq("routine_version_id", version.id).order("position");
  if (daysError || !days) return <AlumnaShell section="entrenamiento"><p>No pudimos consultar los días.</p></AlumnaShell>;
  // La rutina publicada ya contiene los nombres de los ejercicios por día.
  // Es información de orientación: no se exponen series, cargas, RIR ni tempo.
  const { data: exercisePreviews, error: exercisesError } = days.length
    ? await supabase
        .from("version_exercise")
        .select("version_day_id, exercise_name_snapshot, position")
        .in("version_day_id", days.map((day) => day.id))
        .order("position")
    : { data: [], error: null };
  if (exercisesError || !exercisePreviews) {
    return <AlumnaShell section="entrenamiento"><p>No pudimos consultar los ejercicios de la rutina.</p></AlumnaShell>;
  }
  const exercisesByDay = new Map<string, string[]>(days.map((day) => [day.id, []]));
  for (const exercise of exercisePreviews) {
    exercisesByDay.get(exercise.version_day_id)?.push(exercise.exercise_name_snapshot);
  }
  const { start, end } = argentinaWeek();
  const [{ data: sessions, error: sessionError }, { data: openSession, error: openError }] = await Promise.all([
    supabase.from("training_session").select("version_day_id, status, completion, started_at").eq("client_id", client.id).eq("routine_version_id", version.id).gte("started_at", start).lt("started_at", end),
    supabase.from("training_session").select("id, version_day_id").eq("client_id", client.id).eq("status", "open").maybeSingle(),
  ]);
  if (sessionError || openError) return <AlumnaShell section="entrenamiento"><p>No pudimos consultar el entrenamiento.</p></AlumnaShell>;
  // Solo los cierres con actividad registrada se consideran días realizados esta semana.
  const performedDays = new Set((sessions ?? []).filter(s => s.status === "closed" && (s.completion === "complete" || s.completion === "partial")).map(s => s.version_day_id));
  const available = days.filter(day => !performedDays.has(day.id));
  return (
    <AlumnaShell section="entrenamiento" trainingHref={openSession ? `/alumna/entrenamiento/${openSession.id}` : "/alumna/entrenar"}>
      <main className={styles.content}>
        <Link className={styles.back} href="/alumna">← Volver a mi inicio</Link>
        <header className={styles.pageHeader}><p className={styles.eyebrow}>Entrenamientos de esta semana</p><h1 className={styles.title}>Elegí qué día entrenar</h1><p className={styles.intro}>{routine.name}</p></header>
        {openSession && <section className={styles.notice} data-tone="good"><h2 className={styles.cardTitle}>Tenés un entrenamiento abierto</h2><p>Terminá o continuá el que ya empezaste.</p><div className={styles.actions}><Link className={styles.button} data-primary="true" href={`/alumna/entrenamiento/${openSession.id}`}>Continuar entrenamiento</Link></div></section>}
        <div className={styles.stack}>
          <h2 className={styles.sectionTitle}>Días disponibles ({available.length})</h2>
          {available.length ? <div className={styles.days}>
            {available.map((day) => {
              const exerciseNames = exercisesByDay.get(day.id) ?? [];
              return (
                <section className={`${styles.card} ${previewStyles.dayCard}`} key={day.id}>
                  <div className={previewStyles.summary}>
                    <h3 className={styles.cardTitle}>{day.label}</h3>
                    <p className={styles.muted}>Disponible esta semana</p>
                    {!openSession && (
                      <form action={startTrainingDay}>
                        <input type="hidden" name="version_day_id" value={day.id} />
                        <button className={styles.button} data-primary="true" type="submit">
                          Iniciar este día
                        </button>
                      </form>
                    )}
                  </div>
                  <div className={previewStyles.preview}>
                    <h4 className={previewStyles.previewTitle}>Ejercicios de este día</h4>
                    {exerciseNames.length > 0 ? (
                      <ul className={previewStyles.exerciseNames}>
                        {exerciseNames.map((name, index) => (
                          <li key={`${day.id}-${index}`}>{name}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className={previewStyles.empty}>Todavía no hay ejercicios para mostrar.</p>
                    )}
                  </div>
                </section>
              );
            })}
          </div> : <p className={styles.notice} data-tone="good">No te quedan días pendientes de este plan esta semana.</p>}
          {performedDays.size > 0 && <section className={styles.card}>
            <h2 className={styles.cardTitle}>Realizados esta semana</h2>
            {days.filter(d => performedDays.has(d.id)).map(day => {
              const complete = sessions?.some(s => s.version_day_id === day.id && s.completion === "complete");
              return <p key={day.id}>
                <span className={styles.statusPill} data-tone={complete ? "good" : "warning"}>
                  {complete ? "Completado" : "Parcial"}
                </span> {day.label}
              </p>;
            })}
          </section>}
        </div>
        <div className={styles.actions}><Link className={styles.button} href="/alumna/rutina">Ver rutina completa</Link></div>
      </main>
    </AlumnaShell>
  );
}
export default function Page() { return <Suspense fallback={<LoadingState message="Cargando tus días disponibles…" />}><TrainingPicker /></Suspense>; }
