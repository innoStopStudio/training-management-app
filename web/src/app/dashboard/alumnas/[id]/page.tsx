import LoadingState from "@/app/_components/LoadingState";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import CoachShell, { getCoachDisplayName } from "../../_components/CoachShell";
import dashboard from "../../dashboard.module.css";
import styles from "../alumnas.module.css";

type AlumnaPageProps = {
  params: Promise<{ id: string }>;
};

const argentinaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function formatBirthDate(value: unknown): { date: string; age: string } {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return { date: "—", age: "—" };

  const [, year, month, day] = match;
  const parts = argentinaDate.formatToParts(new Date());
  const todayYear = Number(parts.find((part) => part.type === "year")?.value);
  const todayMonth = Number(parts.find((part) => part.type === "month")?.value);
  const todayDay = Number(parts.find((part) => part.type === "day")?.value);
  const birthdayPassed = todayMonth * 100 + todayDay >= Number(month) * 100 + Number(day);
  const years = todayYear - Number(year) - (birthdayPassed ? 0 : 1);

  return { date: `${day}/${month}/${year}`, age: years >= 0 ? `${years} años` : "—" };
}

function DataField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children ?? "—"}</dd>
    </div>
  );
}

async function AlumnaContent({ params }: AlumnaPageProps) {
  await connection();

  const { id } = await params;
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profile")
    .select("display_name, role, status")
    .eq("auth_user_id", authData.user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.role !== "coach" ||
    profile.status !== "active"
  ) {
    return <main className={dashboard.feedback}><p>Acceso restringido. No tenés permisos para acceder a esta información.</p></main>;
  }

  const { data: alumna, error: alumnaError } = await supabase
    .from("client_profile")
    .select("id, first_name, last_name, email_normalized, date_of_birth, nationality, residence_country, region, city, phone, height_cm, occupation")
    .eq("id", id)
    .maybeSingle();

  if (!alumnaError && !alumna) {
    notFound();
  }

  const displayName = getCoachDisplayName(profile.display_name);
  const breadcrumbs = (
    <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
      <Link href="/dashboard">Inicio</Link>
      <span aria-hidden="true">/</span>
      <Link href="/dashboard/alumnas">Alumnas</Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page">Ficha</span>
    </nav>
  );

  if (alumnaError || !alumna) {
    return (
      <CoachShell currentSection="alumnas" sectionIsPage={false} displayName={displayName}>
        {breadcrumbs}
        <h1 className={dashboard.title}>Ficha de alumna</h1>
        <p className={styles.notice} role="alert">No pudimos cargar la ficha de esta alumna.</p>
      </CoachShell>
    );
  }

  const { data: responsibleName, error: responsibleError } = await supabase.rpc(
    "get_client_responsible_name",
    { p_client_id: id }
  );

  const responsibleLabel = responsibleError
    ? "No pudimos consultar la responsable."
    : typeof responsibleName === "string" && responsibleName.trim()
      ? responsibleName.trim()
      : "Sin responsable asignada.";

  const name = `${alumna.first_name} ${alumna.last_name}`.trim() || "Alumna";
  const birth = formatBirthDate(alumna.date_of_birth);
  const profilePath = `/dashboard/alumnas/${encodeURIComponent(id)}`;

  return (
    <CoachShell currentSection="alumnas" sectionIsPage={false} displayName={displayName}>
      {breadcrumbs}
      <header className={styles.pageHeader}>
        <div>
          <h1 className={dashboard.title}>{name}</h1>
          <p className={dashboard.intro}>Ficha de alumna</p>
        </div>
      </header>

      <section className={`${styles.panel} ${styles.responsibility}`} aria-labelledby="coach-alumna-responsible">
        <div>
          <h2 id="coach-alumna-responsible" className={styles.panelTitle}>Responsable de seguimiento</h2>
          <p className={styles.muted}><strong>{responsibleLabel}</strong></p>
        </div>
        <Link href={`${profilePath}/responsable`} className={styles.secondaryButton}>
          Cambiar responsable
        </Link>
      </section>

      <div className={styles.profileGrid}>
        <div className={styles.profileDetails}>
          <section className={styles.panel} aria-labelledby="coach-alumna-contact">
            <h2 id="coach-alumna-contact" className={styles.panelTitle}>Identificación y contacto</h2>
            <dl className={styles.dataGrid}>
              <DataField label="Correo electrónico">{alumna.email_normalized}</DataField>
              <DataField label="Celular">{alumna.phone}</DataField>
              <DataField label="Fecha de nacimiento">{birth.date}</DataField>
              <DataField label="Edad">{birth.age}</DataField>
              <DataField label="Nacionalidad">{alumna.nationality}</DataField>
              <DataField label="País de residencia">{alumna.residence_country}</DataField>
              <DataField label="Provincia o región">{alumna.region}</DataField>
              <DataField label="Ciudad">{alumna.city}</DataField>
            </dl>
          </section>

          <section className={styles.panel} aria-labelledby="coach-alumna-follow-up">
            <h2 id="coach-alumna-follow-up" className={styles.panelTitle}>Datos para el seguimiento</h2>
            <dl className={styles.dataGrid}>
              <DataField label="Altura">{alumna.height_cm == null ? null : `${alumna.height_cm} cm`}</DataField>
              <DataField label="Ocupación">{alumna.occupation}</DataField>
            </dl>
          </section>
        </div>

        <div className={styles.profileActions}>
          <section className={styles.panel} aria-labelledby="coach-alumna-history">
            <h2 id="coach-alumna-history" className={styles.panelTitle}>Historial de entrenamientos</h2>
            <p className={styles.muted}>Consultá los entrenamientos y las cargas registradas.</p>
            <Link href={`${profilePath}/historial`} className={`${styles.secondaryButton} ${styles.fullButton}`}>
              Ver historial de entrenamientos
            </Link>
          </section>

          <section className={styles.panel} aria-labelledby="coach-alumna-invite">
            <h2 id="coach-alumna-invite" className={styles.panelTitle}>Acceso de la alumna</h2>
            <p className={styles.muted}>Gestioná la invitación por correo.</p>
            <Link href={`${profilePath}/invitar`} className={`${styles.secondaryButton} ${styles.fullButton}`}>
              Invitar a la alumna
            </Link>
          </section>
        </div>
      </div>
    </CoachShell>
  );
}

export default function AlumnaPage(props: AlumnaPageProps) {
  return (
    <Suspense fallback={<LoadingState message="Cargando ficha…" />}>
      <AlumnaContent {...props} />
    </Suspense>
  );
}
