import LoadingState from "@/app/_components/LoadingState";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import LogoutButton from "../_components/LogoutButton";
import CoachShell, { getCoachDisplayName } from "./_components/CoachShell";
import styles from "./dashboard.module.css";

const shortcuts = [
  {
    href: "/dashboard/alumnas",
    label: "Alumnas",
    letter: "A",
    description: "Altas y seguimiento",
    action: "Ver alumnas",
  },
  {
    href: "/dashboard/ejercicios",
    label: "Ejercicios",
    letter: "E",
    description: "Gestioná la biblioteca",
    action: "Abrir ejercicios",
  },
  {
    href: "/dashboard/plantillas",
    label: "Planificación",
    letter: "P",
    description: "Plantillas, borradores y rutinas publicadas",
    action: "Abrir planificación",
  },
] as const;

function DashboardMessage({
  title,
  message,
  canLogOut = false,
}: {
  title: string;
  message: string;
  canLogOut?: boolean;
}) {
  return (
    <main className={styles.feedback}>
      <h1>{title}</h1>
      <p>{message}</p>
      {canLogOut && <div className={styles.logout}><LogoutButton /></div>}
    </main>
  );
}

async function DashboardContent() {
  await connection();

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profile")
    .select("display_name, role, status")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (profileError) {
    return <DashboardMessage title="No pudimos consultar tu perfil" message="Volvé a intentarlo." canLogOut />;
  }

  if (!profile || profile.status !== "active") {
    return <DashboardMessage title="Acceso no habilitado" message="Tu cuenta no tiene acceso habilitado." canLogOut />;
  }

  if (profile.role !== "coach") {
    return <DashboardMessage title="Acceso restringido" message="No tenés permisos para acceder a esta sección." canLogOut />;
  }

  const displayName = getCoachDisplayName(profile.display_name);
  const firstName = displayName.split(/\s+/)[0];

  return (
    <CoachShell currentSection="inicio" displayName={displayName}>
      <p className={styles.eyebrow}>Inicio</p>
      <h1 className={styles.title}>Hola, {firstName}</h1>
      <p className={styles.intro}>Gestioná tus alumnas desde acá.</p>

      <section className={styles.quickAccess} aria-labelledby="quick-access-title">
        <h2 id="quick-access-title" className={styles.sectionTitle}>Accesos rápidos</h2>
        <ul className={styles.cards}>
          {shortcuts.map(({ href, label, letter, description, action }) => (
            <li key={href}>
              <Link className={styles.card} href={href}>
                <span className={styles.cardBadge} aria-hidden="true">{letter}</span>
                <span className={styles.cardTitle}>{label}</span>
                <span className={styles.cardDescription}>{description}</span>
                <span className={styles.cardAction}>{action}</span>
                <svg className={styles.chevron} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 5 7 7-7 7" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </CoachShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingState message="Cargando tu panel de inicio…" />}>
      <DashboardContent />
    </Suspense>
  );
}
