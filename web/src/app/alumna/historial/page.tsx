import LoadingState from "@/app/_components/LoadingState";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireActiveUser } from "@/lib/auth/active-user";
import TrainingHistoryList from "@/app/_components/TrainingHistoryList";
import AlumnaShell from "../_components/AlumnaShell";
import styles from "../alumna.module.css";

async function AlumnaHistoryContent() {
  await connection();

  const { supabase, role, userId } =
    await requireActiveUser();

  if (role !== "client") {
    return <main className={styles.feedback}><p>Acceso restringido.</p></main>;
  }

  const { data: client, error } = await supabase
    .from("client_profile")
    .select("id")
    .eq("account_id", userId)
    .maybeSingle();

  if (error || !client) {
    return <main className={styles.feedback}><p>No encontramos tu ficha.</p></main>;
  }

  return (
    <AlumnaShell section="historial">
      <div className={styles.history}>
        <TrainingHistoryList
          clientId={client.id}
          title="Mi historial"
          backHref="/alumna"
          detailBaseHref="/alumna/historial"
        />
      </div>
    </AlumnaShell>
  );
}

export default function AlumnaHistoryPage() {
  return (
    <Suspense fallback={<LoadingState message="Cargando historial…" />}>
      <AlumnaHistoryContent />
    </Suspense>
  );
}