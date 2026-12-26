import CoachShell from "@/app/dashboard/_components/CoachShell";
import CollaboratorShell from "@/app/colaboradora/_components/CollaboratorShell";
import LoadingState from "@/app/_components/LoadingState";

import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import TrainingHistoryList from "@/app/_components/TrainingHistoryList";

type Props = {
  params: Promise<{ id: string }>;
};

async function ClientHistoryContent({ params }: Props) {
  await connection();

  const { id } = await params;
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach" && role !== "collaborator") {
    return <main><p>Acceso restringido. No tenés permisos para acceder a esta información.</p></main>;
  }

  const { data: client, error } = await supabase
    .from("client_profile")
    .select("id, first_name, last_name")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return <main><p>No pudimos cargar la ficha.</p></main>;
  }

  if (!client) notFound();

  const content = <TrainingHistoryList
    clientId={client.id}
    title={`Historial de ${client.first_name} ${client.last_name}`}
    backHref={role === "collaborator" ? `/colaboradora/alumnas/${client.id}` : `/dashboard/alumnas/${client.id}`}
    detailBaseHref={`/dashboard/alumnas/${client.id}/historial`}
  />;
  return role === "coach" ?
    <CoachShell currentSection="alumnas" sectionIsPage={false} displayName="Entrenadora">{content}</CoachShell> :
    <CollaboratorShell section="alumnas" sectionIsPage={false}>{content}</CollaboratorShell>;
}

export default function ClientHistoryPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState message="Cargando historial..." />}>
      <ClientHistoryContent {...props} />
    </Suspense>
  );
}