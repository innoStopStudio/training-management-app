import LoadingState from "@/app/_components/LoadingState";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import { WorkspaceHeading } from "../../../dashboard/_components/CoachWorkspace";
import workspace from "../../../dashboard/coach-workspace.module.css";
import CollaboratorShell from "../../_components/CollaboratorShell";
import { assignmentForClient, collaboratorName, isUuid } from "../../_components/access";
import styles from "../../colaboradora.module.css";

type Props = { params: Promise<{ id: string }> };

function Field({ label, value }: { label: string; value?: string | number | null }) {
  return <div><dt>{label}</dt><dd>{value || "No informado"}</dd></div>;
}

function formatBirthDate(value: string) {
  const parts = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return null;
  const [, year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

async function AssignedProfile({ params }: Props) {
  await connection();
  const { supabase, role, userId } = await requireActiveUser();
  if (role !== "collaborator") return <main><p>Acceso restringido. No tenés permisos para acceder a esta información.</p></main>;

  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { data: assignment, error: assignmentError } = await assignmentForClient(supabase, userId, id);
  if (assignmentError) {
    return (
      <CollaboratorShell section="alumnas" sectionIsPage={false}>
        <p role="alert">No pudimos verificar la asignación. Volvé a intentar.</p>
      </CollaboratorShell>
    );
  }
  if (!assignment) notFound();

  const [name, profile, routines] = await Promise.all([
    collaboratorName(supabase, userId),
    supabase.from("client_profile")
      .select("first_name, last_name, email_normalized, phone, date_of_birth, residence_country, region, city, height_cm")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("client_routine")
      .select("id, name, is_current")
      .eq("client_id", id),
  ]);

  const client = profile.data;
  if (profile.error) {
    return (
      <CollaboratorShell section="alumnas" sectionIsPage={false} displayName={name}>
        <p role="alert">No pudimos cargar la ficha seleccionada. Volvé a intentar.</p>
      </CollaboratorShell>
    );
  }
  if (!client) notFound();

  const allRoutines = routines.data ?? [];
  const currentRoutine = allRoutines.find((routine) => routine.is_current);
  const { data: versions, error: versionsError } = allRoutines.length > 0
    ? await supabase.from("routine_version")
      .select("id, routine_id, valid_to, version_number, published_at")
      .in("routine_id", allRoutines.map((routine) => routine.id))
      .order("published_at", { ascending: false })
    : { data: [], error: null };
  const current = versions?.find((version) => version.routine_id === currentRoutine?.id && version.valid_to === null);
  const earlier = (versions ?? []).filter((version) => version.valid_to !== null);
  const time = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

  return (
    <CollaboratorShell section="alumnas" sectionIsPage={false} displayName={name}>
      <div className={workspace.workspace}>
        <Link className={workspace.back} href="/colaboradora/alumnas">Volver a alumnas asignadas</Link>
        <WorkspaceHeading
          eyebrow="Inicio / Alumnas asignadas / Ficha"
          title={`${client.first_name} ${client.last_name}`}
          description="Ficha de alumna · Solo lectura"
          action={<span className={workspace.badge}>Alumna asignada a vos</span>}
        />
        <section className={workspace.panel} aria-labelledby="responsable">
          <h2 id="responsable">Responsable del seguimiento</h2>
          <p>{name || "Vos"}</p>
        </section>

        <div className={styles.profileGrid}>
          <div className={styles.stack}>
            <section className={workspace.panel} aria-labelledby="contacto">
              <h2 id="contacto">Identificación y contacto</h2>
              <dl className={styles.fields}>
                <Field label="Correo electrónico" value={client.email_normalized} />
                <Field label="Celular" value={client.phone} />
                <Field label="Nacimiento" value={formatBirthDate(client.date_of_birth ?? "")} />
                <Field label="País de residencia" value={client.residence_country} />
                <Field label="Provincia / Región" value={client.region} />
                <Field label="Ciudad" value={client.city} />
              </dl>
            </section>
            <section className={workspace.panel} aria-labelledby="seguimiento">
              <h2 id="seguimiento">Datos para el seguimiento</h2>
              <dl className={styles.fields}>
                <Field label="Altura" value={client.height_cm == null ? null : `${client.height_cm} cm`} />
              </dl>
            </section>
          </div>

          <aside className={styles.stack} aria-label="Rutinas e historial">
            <section className={workspace.panel} aria-labelledby="vigente">
              <h2 id="vigente">Rutina vigente</h2>
              {routines.error || versionsError
                ? <p role="alert">No pudimos consultar la rutina.</p>
                : current
                  ? <>
                      <p className={workspace.muted}>{currentRoutine?.name}</p>
                      <Link className={workspace.button} href={`/dashboard/rutinas/${current.id}`}>Ver rutina vigente</Link>
                    </>
                  : <p>Todavía no hay una rutina publicada vigente.</p>}
            </section>
            <section className={workspace.panel} aria-labelledby="historial">
              <h2 id="historial">Historial de cargas</h2>
              <p className={workspace.muted}>Consultá las sesiones y las cargas registradas.</p>
              <Link className={workspace.button} href={`/dashboard/alumnas/${id}/historial`}>Ver historial</Link>
            </section>
            <section className={workspace.panel} aria-labelledby="versiones">
              <h2 id="versiones">Versiones de rutina</h2>
              {routines.error || versionsError
                ? <p role="alert">No pudimos consultar las versiones.</p>
                : earlier.length > 0 ? (
                  <details className={styles.history}>
                    <summary>Ver rutinas publicadas anteriores</summary>
                    <ul role="list">
                      {earlier.map((version) => {
                        const title = allRoutines.find((routine) => routine.id === version.routine_id)?.name;
                        return (
                          <li key={version.id}>
                            <Link href={`/dashboard/rutinas/${version.id}`}>
                              {title || "Rutina"} · Versión {version.version_number} · {time.format(new Date(version.published_at))}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ) : <p>Todavía no hay versiones anteriores.</p>}
            </section>
          </aside>
        </div>
      </div>
    </CollaboratorShell>
  );
}

export default function AssignedProfilePage(props: Props) {
  return <Suspense fallback={<LoadingState message="Cargando ficha…" />}><AssignedProfile {...props} /></Suspense>;
}
