import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../../../_components/CoachWorkspace";
import styles from "../../../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import ExerciseForm from "../../_components/ExerciseForm";
import { updateExercise } from "../../actions";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

async function EditExerciseContent({
  params,
  searchParams,
}: Props) {
  await connection();

  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  const { data: exercise, error: loadError } =
    await supabase
      .from("exercise")
      .select(
        "id, name, instructions, demo_url, is_active"
      )
      .eq("id", id)
      .maybeSingle();

  if (loadError) {
    return <main><p>No pudimos cargar el ejercicio.</p></main>;
  }

  if (!exercise) {
    notFound();
  }

  return (
    <CoachWorkspace area="ejercicios" role={role}>
      <Link className={styles.back} href="/dashboard/ejercicios">
        Volver a la biblioteca
      </Link>

      <WorkspaceHeading
        eyebrow="Inicio / Ejercicios"
        title="Editar ejercicio"
        description="Actualizá sus indicaciones, demostración o estado."
      />

      {error && (
        <p role="alert">
          {error === "invalid"
            ? "Revisá los campos y el enlace."
            : "No pudimos actualizar el ejercicio."}
        </p>
      )}

      <div className={`${styles.panel} ${styles.narrow}`}>
  <ExerciseForm
          action={updateExercise.bind(null, id)}
          initial={exercise}
          submitLabel="Guardar cambios"
        />
      </div>
    </CoachWorkspace>
  );
}

export default function EditExercisePage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando ejercicio..." />}>
      <EditExerciseContent {...props} />
    </Suspense>
  );
}
