import LoadingState from "@/app/_components/LoadingState";
import CoachWorkspace, { WorkspaceHeading } from "../../_components/CoachWorkspace";
import styles from "../../coach-workspace.module.css";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import { saveDraft } from "../actions";
import { publishDraft } from "../publish-actions";
import DraftEditor, { type DraftEditorDay } from "../_components/DraftEditor";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    saved?: string;
    publishError?: string;
  }>;
};

async function DraftContent({ params, searchParams }: Props) {
  await connection();

  const { id } = await params;
  const { saved, publishError } = await searchParams;
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    return <main><p>Acceso restringido.</p></main>;
  }

  const { data: draft, error: draftError } = await supabase
    .from("routine_draft")
    .select("id, routine_id, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (draftError) {
    return <main><p>No pudimos cargar el borrador.</p></main>;
  }

  if (!draft) {
    notFound();
  }

  const { data: routine } = await supabase
    .from("client_routine")
    .select("id, name, client_id")
    .eq("id", draft.routine_id)
    .single();

  if (!routine) {
    return <main><p>No encontramos la rutina.</p></main>;
  }

  const { data: client } = await supabase
    .from("client_profile")
    .select("first_name, last_name")
    .eq("id", routine.client_id)
    .single();

  const { data: days } = await supabase
    .from("draft_day")
    .select("id, position, label")
    .eq("draft_id", draft.id)
    .order("position");

  if (!days?.length) {
    return <main><p>No encontramos los días de entrenamiento.</p></main>;
  }

  const { data: exercises } = await supabase
    .from("draft_exercise")
    .select(`
      id,
      draft_day_id,
      exercise_name_snapshot,
      instructions_snapshot,
      position,
      tempo
    `)
    .in("draft_day_id", days.map((day) => day.id))
    .order("position");

  if (!exercises?.length) {
    return <main><p>No encontramos los ejercicios.</p></main>;
  }

  const { data: sets } = await supabase
    .from("draft_set")
    .select(`
      id,
      draft_exercise_id,
      set_number,
      prescribed_reps,
      rir
    `)
    .in("draft_exercise_id", exercises.map((item) => item.id))
    .order("set_number");

  if (!sets) {
    return <main><p>No pudimos cargar las series.</p></main>;
  }

  const initialDays: DraftEditorDay[] = days.map((day) => ({
    id: day.id,
    label: day.label,
    exercises: exercises.filter((item) => item.draft_day_id === day.id).map((item) => ({
      id: item.id,
      exercise_name_snapshot: item.exercise_name_snapshot,
      instructions_snapshot: item.instructions_snapshot,
      tempo: item.tempo,
      sets: sets.filter((set) => set.draft_exercise_id === item.id).map((set) => ({
        id: set.id,
        prescribed_reps: set.prescribed_reps,
        rir: set.rir,
      })),
    })),
  }));

  return (
    <CoachWorkspace area="borradores" role={role}>
      <Link className={styles.back} href="/dashboard/borradores">
        Volver a borradores
      </Link>

      <WorkspaceHeading
        eyebrow="Inicio / Planificación / Borradores"
        title="Editar borrador"
        description="Los cambios que guardes acá no modifican la plantilla original de este entrenamiento."
        action={<a href="#publicacion" className={styles.button}>Ir a la revisión</a>}
      />
      <section className={styles.panel} aria-label="Datos del borrador">
        <span className={styles.badge} data-state="draft">Borrador · No publicado</span>
        <p>Alumna: {client ? `${client.first_name} ${client.last_name}` : "No disponible"}</p>
      </section>

      <DraftEditor
        key={`${draft.id}:${draft.updated_at}:${saved ?? ""}`}
        routineName={routine.name}
        initialDays={initialDays}
        saveAction={saveDraft.bind(null, draft.id, draft.updated_at)}
        publishAction={publishDraft.bind(null, draft.id, draft.updated_at)}
        saved={saved === "1"}
        publishFailed={publishError === "1"}
      />
    </CoachWorkspace>
  );
}

export default function DraftPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando borrador..." />}>
      <DraftContent {...props} />
    </Suspense>
  );
}
