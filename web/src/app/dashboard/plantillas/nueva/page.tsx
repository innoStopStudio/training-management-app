import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../../_components/CoachWorkspace";
import styles from "../../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import TemplateComposer from "../_components/TemplateComposer";

async function NewTemplateContent() {
  await connection();

  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  const { data: exercises, error } = await supabase
    .from("exercise")
    .select("id, name")
    .eq("is_active", true)
    .order("name");

  if (error) {
    return <main><p>No pudimos cargar los ejercicios.</p></main>;
  }

  if (!exercises || exercises.length === 0) {
    return (
      <CoachWorkspace area="plantillas" role={role}>
        <WorkspaceHeading eyebrow="Inicio / Plantillas" title="Nueva plantilla" />
        <p className={styles.empty}>
          Primero necesitás crear, al menos, un ejercicio activo en la biblioteca.
        </p>
        <Link className={styles.button} href="/dashboard/ejercicios">
          Ir a la biblioteca
        </Link>
      </CoachWorkspace>
    );
  }

  return (
    <CoachWorkspace area="plantillas" role={role}>
      <Link className={styles.back} href="/dashboard/plantillas">
        Volver a las plantillas
      </Link>

      <WorkspaceHeading
        eyebrow="Inicio / Plantillas"
        title="Nueva plantilla"
        description="Organizá días, ejercicios y series en un plan reutilizable."
      />

      <TemplateComposer library={exercises} />
    </CoachWorkspace>
  );
}

export default function NewTemplatePage() {
  return (
    <Suspense fallback={<LoadingState message="Cargando editor..." />}>
      <NewTemplateContent />
    </Suspense>
  );
}
