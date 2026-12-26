"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reassignClient(clientId: string, formData: FormData) {
  const { supabase, role } = await requireActiveUser();
  if (role !== "coach") redirect("/dashboard");

  const responsibleId = String(formData.get("responsible") ?? "");
  if (!UUID.test(clientId) || !UUID.test(responsibleId)) {
    redirect("/dashboard/alumnas");
  }

  const { error } = await supabase.rpc("reassign_client_responsible", {
    p_client_id: clientId,
    p_responsible_user_id: responsibleId,
  });
  if (error) {
    console.error("Error de reasignación", error.code);
    redirect(`/dashboard/alumnas/${clientId}/responsable?estado=error`);
  }
  revalidatePath(`/dashboard/alumnas/${clientId}`);
  redirect(`/dashboard/alumnas/${clientId}/responsable?estado=ok`);
}
