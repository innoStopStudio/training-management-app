import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../../_components/CoachWorkspace";
import styles from "../../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import { createRoutineDraftFromTemplate } from "../actions";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ copyError?: string; updated?: string }>;
};

async function TemplateContent({
  params,
  searchParams,
}: Props) {
  await connection();

  const { id } = await params;
  const { copyError, updated } = await searchParams;
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach" && role !== "collaborator") {
    return <main><p>Acceso restringido. No tenes permisos para ver este contenido.</p></main>;
  }

  // Recuperar el encabezado de la plantilla.
  const { data: template, error: templateError } =
    await supabase
      .from("routine_template")
      .select("id, name, is_active")
      .eq("id", id)
      .maybeSingle();

  if (templateError) {
    return <main><p>No pudimos cargar la plantilla.</p></main>;
  }

  if (!template) {
    notFound();
  }

  // Recuperar los días.
  const { data: days, error: daysError } =
    await supabase
      .from("template_day")
      .select("id, label, position")
      .eq("template_id", template.id)
      .order("position");

  if (daysError || !days || days.length === 0) {
    return <main><p>No pudimos cargar los días.</p></main>;
  }

  // Recuperar los ejercicios de esos días.
  const { data: items, error: itemsError } =
    await supabase
      .from("template_exercise")
      .select(
        "id, template_day_id, exercise_id, position, tempo"
      )
      .in("template_day_id", days.map((day) => day.id))
      .order("position");

  if (itemsError || !items || items.length === 0) {
    return <main><p>No pudimos cargar los ejercicios.</p></main>;
  }

  // Recuperar las series de esos ejercicios.
  const { data: sets, error: setsError } =
    await supabase
      .from("template_set")
      .select(
        "template_exercise_id, set_number, prescribed_reps, rir"
      )
      .in(
        "template_exercise_id",
        items.map((item) => item.id)
      )
      .order("set_number");

  // Recuperar los nombres de la biblioteca.
  const { data: exercises, error: exercisesError } =
    await supabase
      .from("exercise")
      .select("id, name")
      .in(
        "id",
        [...new Set(items.map((item) => item.exercise_id))]
      );

  if (setsError || exercisesError || !sets) {
    return <main><p>No pudimos cargar las series.</p></main>;
  }

  const exerciseNames = new Map(
    (exercises ?? []).map((exercise) => [
      exercise.id,
      exercise.name,
    ])
  );

let clients: {
  id: string;
  first_name: string;
  last_name: string;
}[] = [];

if (role === "coach") {
  const { data } = await supabase
    .from("client_profile")
    .select("id, first_name, last_name")
    .order("last_name");

  clients = data ?? [];
}

  return (
    <CoachWorkspace area="plantillas" role={role}>
      <Link className={styles.back} href="/dashboard/plantillas">
        Volver a las plantillas
      </Link>

      <WorkspaceHeading
        eyebrow="Inicio / Planificación / Plantillas"
        title={template.name}
        description="Plantilla reutilizable. Podés crear borradores de rutinas para alumnas a partir de esta plantilla."
        action={role === "coach" ? <Link className={styles.button} href={`/dashboard/plantillas/${id}/editar`}>Editar plantilla</Link> : undefined}
      />
      {updated === "1" && <p role="status">Plantilla actualizada correctamente.</p>}
      <span className={styles.badge}>{template.is_active ? "Activa" : "Inactiva"}</span>
      {role === "coach" && (
        <section className={styles.panel}>
          <h2>Crear un borrador para una alumna</h2>

          <p>
            Se creará una copia independiente en estado borrador.
          </p>

          {copyError === "1" && (
            <p role="alert">
              No pudimos crear el borrador.
            </p>
          )}

          {clients.length === 0 ? (
            <p>Primero necesitás registrar una alumna.</p>
          ) : (
            <form action={createRoutineDraftFromTemplate}>
              <input
                type="hidden"
                name="template_id"
                value={template.id}
              />

              <label htmlFor="client_id">
                Alumna destinataria
              </label>

              <select
                id="client_id"
                name="client_id"
                required
              >
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.first_name} {client.last_name}
                  </option>
                ))}
              </select>

              <button type="submit">
                Crear borrador de rutina
              </button>
            </form>
          )}
        </section>
      )}

      {days.map((day) => (
        <section key={day.id} className={styles.day}>
          <h2>{day.label}</h2>

          {items
            .filter((item) => item.template_day_id === day.id)
            .map((item) => (
              <article
                key={item.id}
                className={styles.card}
              >
                <h3>
                  {exerciseNames.get(item.exercise_id)
                    ?? "Ejercicio no disponible"}
                </h3>

                <p>Tempo: {item.tempo}</p>

                <ol>
                  {sets
                    .filter(
                      (set) =>
                        set.template_exercise_id === item.id
                    )
                    .map((set) => (
                      <li key={set.set_number}>
                        Serie {set.set_number}:{" "}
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

export default function TemplatePage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando plantilla..." />}>
      <TemplateContent {...props} />
    </Suspense>
  );
}
