import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import LoadingState from "@/app/_components/LoadingState";
import AlumnaShell from "../_components/AlumnaShell";
import styles from "../alumna.module.css";

async function RoutineContent() {
  await connection();
  const { supabase, role, userId } = await requireActiveUser();
  if (role !== "client") return <main className={styles.feedback}>Acceso restringido.</main>;
  const { data: client } = await supabase.from("client_profile").select("id").eq("account_id", userId).maybeSingle();
  if (!client) return <AlumnaShell section="rutina"><p>No encontramos tu ficha.</p></AlumnaShell>;
  const { data: routine } = await supabase.from("client_routine").select("id, name").eq("client_id", client.id).eq("is_current", true).maybeSingle();
  if (!routine) return <AlumnaShell section="rutina"><main className={styles.content}><h1 className={styles.title}>Mi rutina actual</h1><p>Todavía no tenés una rutina publicada.</p></main></AlumnaShell>;
  const { data: version } = await supabase.from("routine_version").select("id").eq("routine_id", routine.id).is("valid_to", null).maybeSingle();
  if (!version) return <AlumnaShell section="rutina"><p>No pudimos cargar tu rutina.</p></AlumnaShell>;
  const { data: days, error: dayError } = await supabase.from("version_day").select("id, label, position").eq("routine_version_id", version.id).order("position");
  if (dayError || !days) return <AlumnaShell section="rutina"><p>No pudimos cargar los días.</p></AlumnaShell>;
  const { data: exercises, error: exerciseError } = days.length
    ? await supabase.from("version_exercise").select("id, version_day_id, exercise_name_snapshot, instructions_snapshot, tempo, position").in("version_day_id", days.map(d => d.id)).order("position")
    : { data: [], error: null };
  if (exerciseError || !exercises) return <AlumnaShell section="rutina"><p>No pudimos cargar los ejercicios.</p></AlumnaShell>;
  const { data: sets, error: setError } = exercises.length
    ? await supabase.from("version_set").select("id, version_exercise_id, set_number, prescribed_reps, rir").in("version_exercise_id", exercises.map(e => e.id)).order("set_number")
    : { data: [], error: null };
  if (setError) return <AlumnaShell section="rutina"><p>No pudimos cargar las series.</p></AlumnaShell>;
  return (
    <AlumnaShell section="rutina">
      <main className={styles.content}>
        <Link className={styles.back} href="/alumna">← Volver a mi inicio</Link>
        <header className={styles.pageHeader}><p className={styles.eyebrow}>Mi rutina actual</p><h1 className={styles.title}>{routine.name}</h1><p className={styles.intro}>Consultá todos tus días, ejercicios y series pautadas.</p></header>
        <div className={styles.stack}>
          {days.map(day => <section className={styles.card} key={day.id}>
            <h2 className={styles.sectionTitle}>{day.label}</h2>
            {(exercises ?? []).filter(e => e.version_day_id === day.id).map(e => <article key={e.id} className={styles.routineExercise}>
              <h3 className={styles.cardTitle}>{e.exercise_name_snapshot}</h3>
              <p>{e.instructions_snapshot}</p><p className={styles.muted}>Tempo: {e.tempo}</p>
              <ul className={styles.exerciseList}>
                {(sets ?? []).filter(set => set.version_exercise_id === e.id).map(set => <li key={set.id}>Serie {set.set_number}: {set.prescribed_reps} repeticiones{set.rir !== null ? ` · RIR ${set.rir}` : ""}</li>)}
              </ul>
            </article>)}
          </section>)}
        </div>
        <div className={styles.actions}><Link className={styles.button} data-primary="true" href="/alumna/entrenar">Elegir entrenamiento</Link></div>
      </main>
    </AlumnaShell>
  );
}
export default function Page() { return <Suspense fallback={<LoadingState message="Cargando mi rutina…" />}><RoutineContent /></Suspense>; }
