import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/active-user";
import styles from "./training-history.module.css";

type Props = { clientId: string; title: string; backHref: string; detailBaseHref: string };
const timezone = "America/Argentina/Buenos_Aires";
function completionLabel(value: string | null) {
  if (value === "complete") return { label: "Completado", status: "complete" };
  if (value === "partial") return { label: "Parcial", status: "partial" };
  return { label: "No realizado", status: "none" };
}
export default async function TrainingHistoryList({ clientId, title, backHref, detailBaseHref }: Props) {
  const { supabase, role } = await requireActiveUser();
  if (!role) return <p>Acceso restringido.</p>;
  const { data: sessions, error } = await supabase.from("training_session")
    .select("id, version_day_id, started_at, closed_at, completion")
    .eq("client_id", clientId).eq("status", "closed")
    .order("closed_at", { ascending: false });
  if (error) return <p>No pudimos cargar el historial.</p>;
  const ids = [...new Set((sessions ?? []).map(s => s.version_day_id))];
  const { data: days, error: daysError } = ids.length
    ? await supabase.from("version_day").select("id, label").in("id", ids)
    : { data: [], error: null };
  if (daysError) return <p>No pudimos cargar los días.</p>;
  const names = new Map((days ?? []).map(d => [d.id, d.label]));
  return (
    <div className={styles.container}>
      <Link className={styles.back} href={backHref}>
        ← {role === "client" ? "Volver a mi inicio" : "Volver al perfil de la alumna"}
      </Link>
      <header className={styles.header}><h1>{title}</h1><p className={styles.subtitle}>Entrenamientos finalizados y cargas registradas.</p></header>
      {!sessions?.length ? <p>Todavía no hay entrenamientos finalizados.</p> : (
        <ul className={styles.list} role="list">
          {sessions.map(session => {
            const result = completionLabel(session.completion);
            return <li key={session.id}>
              <Link className={styles.session} href={`${detailBaseHref}/${session.id}`}>
                <strong>{names.get(session.version_day_id) ?? "Entrenamiento"}</strong>
                <small>{session.closed_at ? new Date(session.closed_at).toLocaleString("es-AR", { timeZone: timezone }) : "Sin fecha de cierre"}</small>
                <span className={styles.pill} data-status={result.status}>{result.label}</span>
                <small>Ver ejercicios y cargas →</small>
              </Link>
            </li>;
          })}
        </ul>
      )}
    </div>
  );
}
