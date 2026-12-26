import LoadingState from "@/app/_components/LoadingState";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import AlumnaShell from "./_components/AlumnaShell";
import styles from "./alumna.module.css";

type Props = {
  searchParams: Promise<{ error?: string }>;
};

async function AlumnaContent({ searchParams }: Props) {
  await connection();

  const { error } = await searchParams;
  const { supabase, role, userId } =
    await requireActiveUser();

  if (role !== "client") {
    return <main className={styles.feedback}><p>Acceso restringido.</p></main>;
  }

  const { data: client, error: clientError } =
    await supabase
      .from("client_profile")
      .select("id, first_name, last_name")
      .eq("account_id", userId)
      .maybeSingle();

  if (clientError) {
    return <main className={styles.feedback}><p>No pudimos consultar tu ficha.</p></main>;
  }

  if (!client) {
    return (
      <AlumnaShell section="inicio">
        <main className={styles.content}>
          <header className={styles.pageHeader}>
            <p className={styles.eyebrow}>Inicio · Alumna</p>
            <h1 className={styles.title}>Mi entrenamiento</h1>
          </header>
          <section className={styles.card} id="rutina-vigente">
            <h2 className={styles.cardTitle} id="entrenar-ahora">Ficha sin vincular</h2>
            <p className={styles.muted}>Tu cuenta todavía no tiene una ficha vinculada.</p>
          </section>
        </main>
      </AlumnaShell>
    );
  }

  const { data: routine, error: routineError } =
    await supabase
      .from("client_routine")
      .select("id, name")
      .eq("client_id", client.id)
      .eq("is_current", true)
      .maybeSingle();

  if (routineError) {
    return <main className={styles.feedback}><p>No pudimos cargar tu rutina.</p></main>;
  }

  if (!routine) {
    return (
      <AlumnaShell section="inicio">
        <main className={styles.content}>
          <header className={styles.pageHeader}>
            <p className={styles.eyebrow}>Inicio · Alumna</p>
            <h1 className={styles.title}>Hola, {client.first_name}</h1>
            <p className={styles.intro}>Tu espacio para consultar y registrar entrenamientos.</p>
          </header>
          <section className={styles.card} id="rutina-vigente">
            <p className={styles.eyebrow}>Mi rutina</p>
            <h2 className={styles.sectionTitle} id="entrenar-ahora">Todavía no tenés una rutina vigente</h2>
            <p className={styles.muted}>
              Cuando tu entrenadora publique una rutina, vas a poder consultarla y empezar desde acá.
            </p>
          </section>
        </main>
      </AlumnaShell>
    );
  }

  const { data: version, error: versionError } =
    await supabase
      .from("routine_version")
      .select("id, version_number")
      .eq("routine_id", routine.id)
      .is("valid_to", null)
      .maybeSingle();

  if (versionError || !version) {
    return <main className={styles.feedback}><p>No pudimos cargar la versión vigente.</p></main>;
  }

  const { data: days, error: daysError } =
    await supabase
      .from("version_day")
      .select("id, label, position")
      .eq("routine_version_id", version.id)
      .order("position");

  if (daysError || !days?.length) {
    return <main className={styles.feedback}><p>No pudimos cargar los días de entrenamiento.</p></main>;
  }

  const { data: openSession, error: sessionError } =
    await supabase
      .from("training_session")
      .select("id")
      .eq("client_id", client.id)
      .eq("status", "open")
      .maybeSingle();

  if (sessionError) {
    return <main className={styles.feedback}><p>No pudimos cargar tu entrenamiento.</p></main>;
  }

  return (
    <AlumnaShell
      section="inicio"
      trainingHref={openSession ? `/alumna/entrenamiento/${openSession.id}` : "/alumna/entrenar"}
    >
      <main className={styles.content}>
        <header className={styles.pageHeader}>
          <p className={styles.eyebrow}>Inicio · Alumna</p>
          <h1 className={styles.title}>Hola, {client.first_name}</h1>
          <p className={styles.intro}>Tu espacio para consultar y registrar entrenamientos.</p>
        </header>

        <div className={styles.stack}>
          <section id="rutina-vigente" className={`${styles.card} ${styles.anchor}`}>
            <p className={styles.eyebrow}>Mi rutina actual</p>
            <h2 className={styles.routineName}>{routine.name}</h2>
            <span className={styles.badge}>{days.length} {days.length === 1 ? "día" : "días"} en el plan</span>
            <div className={styles.actions}>
              <Link className={styles.button} href="/alumna/rutina">Ver rutina completa</Link>
            </div>
          </section>

          {error === "start" && (
            <p className={styles.notice} data-tone="critical" role="alert">No pudimos iniciar el entrenamiento. Intentá nuevamente.</p>
          )}

          {openSession ? (
            <section className={styles.notice} data-tone="good">
              <h2 className={styles.cardTitle}>Tenés un entrenamiento abierto</h2>
              <p>Podés retomar la sesión que empezaste.</p>
              <div className={styles.actions}>
                <Link className={styles.button} data-primary="true" href={`/alumna/entrenamiento/${openSession.id}`}>Continuar entrenamiento</Link>
              </div>
            </section>
          ) : (
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>¿Entrenás hoy?</h2>
              <p className={styles.muted}>Consultá qué días te quedan disponibles esta semana.</p>
              <div className={styles.actions}>
                <Link className={styles.button} data-primary="true" href="/alumna/entrenar">Elegir día para entrenar</Link>
              </div>
            </section>
          )}

          <div className={styles.actions}>
            <Link className={styles.button} href="/alumna/historial">
              Ver mi historial de entrenamientos
            </Link>
          </div>
        </div>
      </main>
    </AlumnaShell>
  );
}

export default function AlumnaPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando tu panel de inicio…" />}>
      <AlumnaContent {...props} />
    </Suspense>
  );
}