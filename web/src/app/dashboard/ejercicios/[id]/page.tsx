import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import CoachWorkspace, { WorkspaceHeading } from "../../_components/CoachWorkspace";
import styles from "../../coach-workspace.module.css";
import LoadingState from "@/app/_components/LoadingState";

type Props = { params: Promise<{ id: string }> };

async function ExerciseDetail({ params }: Props) {
  await connection();
  const { id } = await params;
  const { supabase, role } = await requireActiveUser();
  if (role !== "coach" && role !== "collaborator") return <main><p>Acceso restringido.</p></main>;

  const { data: exercise, error } = await supabase.from("exercise")
    .select("id, name, instructions, demo_url, is_active")
    .eq("id", id).maybeSingle();
  if (error) return <main><p>No pudimos cargar el ejercicio.</p></main>;
  if (!exercise) notFound();
  return (
    <CoachWorkspace area="ejercicios" role={role}>
      <Link className={styles.back} href="/dashboard/ejercicios">← Volver a biblioteca de ejercicios</Link>
      <WorkspaceHeading eyebrow="Inicio / Ejercicios / Detalle" title={exercise.name} description="Indicaciones y demostración" />
      <section className={`${styles.panel} ${styles.narrow}`}>
        <span className={styles.badge}>{exercise.is_active ? "Activo" : "Inactivo"}</span>
        <h2>Cómo realizarlo</h2>
        <p className={styles.instructions}>{exercise.instructions}</p>
        <div className={styles.actions}>
          {exercise.demo_url && (
            <a className={styles.button} href={exercise.demo_url} target="_blank" rel="noopener noreferrer">Ver demostración ↗</a>
          )}
          {role === "coach" && (
            <Link className={styles.button} data-primary href={`/dashboard/ejercicios/${exercise.id}/editar`}>Editar ejercicio</Link>
          )}
        </div>
      </section>
    </CoachWorkspace>
  );
}
export default function Page(props: Props) {
  return <Suspense fallback={<LoadingState message="Cargando ejercicio…" />}><ExerciseDetail {...props} /></Suspense>;
}
