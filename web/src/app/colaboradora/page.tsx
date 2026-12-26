import LoadingState from "@/app/_components/LoadingState";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireActiveUser } from "@/lib/auth/active-user";
import dashboard from "../dashboard/dashboard.module.css";
import CollaboratorShell from "./_components/CollaboratorShell";
import { collaboratorName } from "./_components/access";
import styles from "./colaboradora.module.css";

async function CollaboratorHome() {
  await connection();
  const { supabase, role, userId } = await requireActiveUser();

  if (role !== "collaborator") {
    return <main><p>Acceso restringido.</p></main>;
  }

  const name = await collaboratorName(supabase, userId);
  const firstName = name.split(/\s+/)[0];

  return (
    <CollaboratorShell section="inicio" displayName={name}>
      <p className={dashboard.eyebrow}>Inicio · Colaboradora</p>
      <h1 className={dashboard.title}>{firstName ? `Hola, ${firstName}` : "Tu panel"}</h1>
      <p className={dashboard.intro}>Consultá el seguimiento de tus alumnas asignadas.</p>
      <section className={dashboard.quickAccess} aria-labelledby="accesos">
        <h2 className={dashboard.sectionTitle} id="accesos">Accesos rápidos</h2>
        <ul className={`${dashboard.cards} ${styles.homeCards}`} role="list">
          <li>
            <Link className={dashboard.card} href="/colaboradora/alumnas">
              <span className={dashboard.cardBadge} aria-hidden="true">A</span>
              <span className={dashboard.cardTitle}>Alumnas asignadas</span>
              <span className={dashboard.cardDescription}>Consultá sus fichas y entrenamientos</span>
              <span className={dashboard.cardAction} aria-hidden="true">Ver alumnas</span>
              <span className={dashboard.chevron} aria-hidden="true">›</span>
            </Link>
          </li>
          <li>
            <Link className={dashboard.card} href="/dashboard/ejercicios">
              <span className={dashboard.cardBadge} aria-hidden="true">E</span>
              <span className={dashboard.cardTitle}>Biblioteca de ejercicios</span>
              <span className={dashboard.cardDescription}>Consultá indicaciones y demostraciones</span>
              <span className={dashboard.cardAction}>Abrir biblioteca</span>
              <span className={dashboard.chevron} aria-hidden="true">›</span>
            </Link>
          </li>
        </ul>
      </section>
    </CollaboratorShell>
  );
}

export default function CollaboratorPage() {
  return <Suspense fallback={<LoadingState message="Cargando tu panel…" />}><CollaboratorHome /></Suspense>;
}
