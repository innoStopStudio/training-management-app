import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../../_components/CoachWorkspace";
import styles from "../../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import ExerciseForm from "../_components/ExerciseForm";
import { createExercise } from "../actions";

type Props = {
  searchParams: Promise<{ error?: string }>;
};

async function NewExerciseContent({ searchParams }: Props) {
  await connection();

  const { error } = await searchParams;
  const { role } = await requireActiveUser();

  if (role !== "coach") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  return (
    <CoachWorkspace area="ejercicios" role={role}>
      <Link className={styles.back} href="/dashboard/ejercicios">
        Volver a la biblioteca
      </Link>

      <WorkspaceHeading
        eyebrow="Inicio / Ejercicios"
        title="Nuevo ejercicio"
        description="Agregá un ejercicio a la biblioteca."
      />

      {error && (
        <p role="alert">
          {error === "invalid"
            ? "Revisá los campos y el enlace."
            : "No pudimos guardar el ejercicio."}
        </p>
      )}

      <div className={`${styles.panel} ${styles.narrow}`}>
  <ExerciseForm
          action={createExercise}
          submitLabel="Guardar ejercicio"
        />
      </div>
    </CoachWorkspace>
  );
}

export default function NewExercisePage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando formulario..." />}>
      <NewExerciseContent {...props} />
    </Suspense>
  );
}
