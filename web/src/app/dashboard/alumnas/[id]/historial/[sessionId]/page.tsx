import CoachShell from "@/app/dashboard/_components/CoachShell";
import CollaboratorShell from "@/app/colaboradora/_components/CollaboratorShell";
import LoadingState from "@/app/_components/LoadingState";

import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import TrainingHistoryDetail from "@/app/_components/TrainingHistoryDetail";

type Props = {
  params: Promise<{
    id: string;
    sessionId: string;
  }>;
};

async function ClientSessionContent({ params }: Props) {
  await connection();

  const { id, sessionId } = await params;
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach" && role !== "collaborator") {
    return <main><p>Acceso restringido. No tenés permisos para acceder a esta información.</p></main>;
  }

  const { data: client } = await supabase
    .from("client_profile")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (!client) notFound();

  const content = <TrainingHistoryDetail
    sessionId={sessionId}
    expectedClientId={client.id}
    backHref={`/dashboard/alumnas/${client.id}/historial`}
  />;
  return role === "coach" ?
    <CoachShell currentSection="alumnas" sectionIsPage={false} displayName="Entrenadora">{content}</CoachShell> :
    <CollaboratorShell section="alumnas" sectionIsPage={false}>{content}</CollaboratorShell>;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando resultados..." />}>
      <ClientSessionContent {...props} />
    </Suspense>
  );
}