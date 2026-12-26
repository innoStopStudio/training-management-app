import LoadingState from "@/app/_components/LoadingState";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireActiveUser } from "@/lib/auth/active-user";
import TrainingHistoryDetail from "@/app/_components/TrainingHistoryDetail";
import AlumnaShell from "../../_components/AlumnaShell";
import styles from "../../alumna.module.css";

type Props = {
  params: Promise<{ id: string }>;
};

async function AlumnaHistoryDetail({ params }: Props) {
  await connection();

  const { id } = await params;
  const { supabase, role, userId } =
    await requireActiveUser();

  if (role !== "client") {
    return <main className={styles.feedback}><p>Acceso restringido.</p></main>;
  }

  const { data: client } = await supabase
    .from("client_profile")
    .select("id")
    .eq("account_id", userId)
    .maybeSingle();

  if (!client) {
    return <main className={styles.feedback}><p>No encontramos tu ficha.</p></main>;
  }

  return (
    <AlumnaShell section="historial" isDetail>
      <div className={styles.history}>
        <TrainingHistoryDetail
          sessionId={id}
          expectedClientId={client.id}
          backHref="/alumna/historial"
        />
      </div>
    </AlumnaShell>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando resultados…" />}>
      <AlumnaHistoryDetail {...props} />
    </Suspense>
  );
}