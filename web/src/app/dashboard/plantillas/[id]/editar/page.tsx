import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import CoachWorkspace, { WorkspaceHeading } from "../../../_components/CoachWorkspace";
import styles from "../../../coach-workspace.module.css";
import TemplateComposer from "../../_components/TemplateComposer";
import { updateTemplate } from "../../actions";
import LoadingState from "@/app/_components/LoadingState";

type Props = { params: Promise<{ id: string }> };
async function EditorContent({ params }: Props) {
  await connection();
  const { id } = await params;
  const { supabase, role } = await requireActiveUser();
  if (role !== "coach") return <main><p>Acceso restringido.</p></main>;
  const { data: template, error } = await supabase.from("routine_template").select("id, name, updated_at").eq("id", id).maybeSingle();
  if (error) return <main><p>No pudimos cargar la plantilla.</p></main>;
  if (!template) notFound();
  const { data: days } = await supabase.from("template_day").select("id, label, position").eq("template_id", template.id).order("position");
  if (!days?.length) return <main><p>No pudimos cargar los días.</p></main>;
  const { data: exercises } = await supabase.from("template_exercise").select("id, template_day_id, exercise_id, position, tempo").in("template_day_id", days.map(d => d.id)).order("position");
  if (!exercises?.length) return <main><p>No pudimos cargar los ejercicios.</p></main>;
  const { data: sets } = await supabase.from("template_set").select("template_exercise_id, set_number, prescribed_reps, rir").in("template_exercise_id", exercises.map(e => e.id)).order("set_number");
  if (!sets) return <main><p>No pudimos cargar las series.</p></main>;
  const { data: library } = await supabase.from("exercise").select("id, name, is_active").order("name");
  if (!library) return <main><p>No pudimos cargar la biblioteca.</p></main>;
  const inactiveUsed = new Set(exercises.map(e => e.exercise_id));
  const allowed = library.filter(e => e.is_active || inactiveUsed.has(e.id)).map(e => ({ id: e.id, name: e.is_active ? e.name : `${e.name} (inactivo)` }));
  const initialDays = days.map(d => ({
    label: d.label,
    exercises: exercises.filter(e => e.template_day_id === d.id).map(e => ({
      exerciseId: e.exercise_id, tempo: e.tempo,
      sets: sets.filter(s => s.template_exercise_id === e.id).map(set => ({ reps: String(set.prescribed_reps), rir: set.rir == null ? "" : String(set.rir) })),
    })),
  }));
  return <CoachWorkspace area="plantillas" role="coach">
    <Link className={styles.back} href={`/dashboard/plantillas/${id}`}>← Volver a la plantilla</Link>
    <WorkspaceHeading eyebrow="Inicio / Planificación / Plantillas" title="Editar plantilla" description="Los cambios afectan únicamente esta plantilla. Los borradores y las rutinas ya publicadas conservan sus copias." />
    <TemplateComposer library={allowed} initialName={template.name} initialDays={initialDays}
      formHandler={updateTemplate.bind(null, id, template.updated_at)} submitLabel="Guardar cambios" cancelHref={`/dashboard/plantillas/${id}`} />
  </CoachWorkspace>;
}
export default function Page(props: Props) { return <Suspense fallback={<LoadingState message="Cargando editor de plantilla…" />}><EditorContent {...props} /></Suspense>; }
