import LoadingState from "@/app/_components/LoadingState";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireActiveUser } from "@/lib/auth/active-user";
import { WorkspaceHeading } from "../../dashboard/_components/CoachWorkspace";
import workspace from "../../dashboard/coach-workspace.module.css";
import CollaboratorShell from "../_components/CollaboratorShell";
import { collaboratorName, currentAssignments } from "../_components/access";

async function AssignedStudents() {
  await connection();
  const { supabase, role, userId } = await requireActiveUser();
  if (role !== "collaborator") return <main><p>Acceso restringido. No tenés permisos para acceder a esta información.</p></main>;

  const [name, assignments] = await Promise.all([
    collaboratorName(supabase, userId),
    currentAssignments(supabase, userId),
  ]);
  const ids = [...new Set((assignments.data ?? []).map((row) => row.client_id))];
  const { data: clients, error } = ids.length > 0
    ? await supabase
      .from("client_profile")
      .select("id, first_name, last_name")
      .in("id", ids)
      .order("last_name")
      .order("first_name")
    : { data: [], error: null };

  return (
    <CollaboratorShell section="alumnas" displayName={name}>
      <div className={workspace.workspace}>
        <WorkspaceHeading
          eyebrow="Inicio / Alumnas asignadas"
          title="Alumnas asignadas"
          description="Desde acá podés consultar sus fichas, rutinas e historial."
        />
        {assignments.error || error ? (
          <p className={workspace.empty} role="alert">No pudimos consultar tus alumnas. Volvé a intentar.</p>
        ) : !clients?.length ? (
          <p className={workspace.empty}>Por el momento, no tenés alumnas asignadas.</p>
        ) : (
          <ul className={workspace.list} role="list">
            {clients.map((client) => {
              const fullName = `${client.first_name} ${client.last_name}`;
              return (
                <li key={client.id} className={workspace.card}>
                  <div className={workspace.cardHeader}>
                    <div><h2>{fullName}</h2></div>
                    <Link className={workspace.button} aria-label={`Ver ficha de ${fullName}`}
                      href={`/colaboradora/alumnas/${client.id}`}>
                      Ver ficha
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </CollaboratorShell>
  );
}

export default function AssignedStudentsPage() {
  return <Suspense fallback={<LoadingState message="Cargando alumnas…" />}><AssignedStudents /></Suspense>;
}
