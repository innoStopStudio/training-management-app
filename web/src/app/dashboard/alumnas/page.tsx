import LoadingState from "@/app/_components/LoadingState";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import CoachShell, { getCoachDisplayName } from "../_components/CoachShell";
import dashboard from "../dashboard.module.css";
import AlumnasDirectory from "./AlumnasDirectory";
import styles from "./alumnas.module.css";

async function AlumnasContent() {
  await connection();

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
    return <main className={dashboard.feedback}><p>Acceso restringido. No tenés permisos para acceder a este contenido.</p></main>;
  }

  const { data: alumnas, error: alumnasError } = await supabase
    .from("client_profile")
    .select("id, first_name, last_name, city")
    .order("last_name", { ascending: true });

  return (
    <CoachShell currentSection="alumnas" displayName={getCoachDisplayName(profile.display_name)}>
      <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
        <Link href="/dashboard">Inicio</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Alumnas</span>
      </nav>

      <header className={styles.pageHeader}>
        <div>
          <h1 className={dashboard.title}>Mis alumnas</h1>
          <p className={dashboard.intro}>Consultá las fichas y abrí el perfil de cada alumna.</p>
        </div>

        {!alumnasError && (
          <Link href="/dashboard/alumnas/nueva" className={styles.primaryButton}>
            + Nueva alumna
          </Link>
        )}
      </header>

      {alumnasError ? (
        <p className={styles.notice} role="alert">No pudimos cargar el listado de alumnas disponible.</p>
      ) : (
        <AlumnasDirectory
          alumnas={(alumnas ?? []).map(({ id, first_name, last_name, city }) => ({
            id,
            name: `${first_name} ${last_name}`.trim() || "Alumna",
            city,
          }))}
        />
      )}
    </CoachShell>
  );
}

export default function AlumnasPage() {
  return (
    <Suspense fallback={<LoadingState message="Cargando listado de alumnas…" />}>
      <AlumnasContent />
    </Suspense>
  );
}
