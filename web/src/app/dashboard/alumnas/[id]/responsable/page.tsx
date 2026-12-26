import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import CoachShell, { getCoachDisplayName } from "../../../_components/CoachShell";
import forms from "../../alumnas-forms.module.css";
import { reassignClient } from "./actions";

type Props = PageProps<"/dashboard/alumnas/[id]/responsable">;

type ResponsibleOption = {
  user_id: string;
  responsible_name: string;
  role_name: string;
};

export default async function ResponsiblePage({ params, searchParams }: Props) {
  const { id } = await params;
  const { estado } = await searchParams;
  const { supabase, role, userId } = await requireActiveUser();
  if (role !== "coach") return <main><p>Acceso restringido.</p></main>;

  const [{ data: client }, { data: profile }] = await Promise.all([
    supabase.from("client_profile").select("id, first_name, last_name")
      .eq("id", id).maybeSingle(),
    supabase.from("user_profile").select("display_name").eq("auth_user_id", userId).maybeSingle(),
  ]);
  if (!client) notFound();

  const { data: options, error: optionsError } = await supabase.rpc("list_active_responsibles");
  const { data: assignment, error: assignmentError } = await supabase
    .from("responsibility_assignment")
    .select("responsible_user_id")
    .eq("client_id", id)
    .is("ends_at", null)
    .maybeSingle();

  const people: ResponsibleOption[] = options ?? [];
  const current = people.find((person) => person.user_id === assignment?.responsible_user_id);
  return (
    <CoachShell currentSection="alumnas" sectionIsPage={false} displayName={getCoachDisplayName(profile?.display_name)}>
      <div className={forms.layout}>
        <Link className={forms.back} href={`/dashboard/alumnas/${id}`}>← Volver a la ficha</Link>
        <header className={forms.header}>
          <h1 className={forms.title}>Responsable de {client.first_name} {client.last_name}</h1>
          <p className={forms.subtitle}>Reasigná el seguimiento de la alumna. El cambio actualiza los permisos de consulta.</p>
        </header>
        {estado === "ok" && <p className={forms.notice} role="status">Responsable actualizada correctamente.</p>}
        {estado === "error" && <p className={`${forms.notice} ${forms.error}`} role="alert">No pudimos reasignar esta alumna. Revisá los datos.</p>}
        {assignmentError && <p className={`${forms.notice} ${forms.error}`} role="alert">No pudimos comprobar la asignación vigente. No vamos a permitir cambiarla hasta resolverlo.</p>}
        {optionsError && <p className={`${forms.notice} ${forms.error}`} role="alert">No pudimos consultar las responsables disponibles.</p>}
        {!assignmentError && !optionsError && (
          <>
            <div className={forms.summary}>
              <strong>Responsable actual:</strong> {current?.responsible_name ?? "Sin responsable activa identificada"}
            </div>
            <form action={reassignClient.bind(null, client.id)} className={forms.form}>
              <div className={forms.field}>
                <label htmlFor="responsible">Nueva responsable</label>
                <select id="responsible" name="responsible" className={forms.select}
                  required defaultValue={assignment?.responsible_user_id ?? ""}>
                  <option value="" disabled>Seleccioná una responsable</option>
                  {people.map((person) => (
                    <option key={person.user_id} value={person.user_id}>
                      {person.responsible_name} ({person.role_name === "coach" ? "Entrenadora" : "Colaboradora"})
                    </option>
                  ))}
                </select>
              </div>
              <div className={forms.actionRow}>
                <button className={forms.button} type="submit" disabled={!people.length}>Guardar cambios</button>
                <Link className={forms.back} href={`/dashboard/alumnas/${id}`}>Cancelar</Link>
              </div>
            </form>
          </>
        )}
      </div>
    </CoachShell>
  );
}
