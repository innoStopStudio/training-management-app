"use server";

import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/auth/app-url";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function inviteClient(clientId: string) {
  if (!UUID.test(clientId)) redirect("/dashboard/alumnas");
  const { supabase, role } = await requireActiveUser();
  if (role !== "coach") redirect("/dashboard");

  const url = `/dashboard/alumnas/${clientId}/invitar`;
  if (process.env.DEMO_MODE === "true") redirect(`${url}?estado=demo`);
  const { data: client, error: clientError } = await supabase
    .from("client_profile")
    .select("id, email_normalized, account_id")
    .eq("id", clientId)
    .maybeSingle();

  if (clientError || !client) redirect(`${url}?estado=no-encontrada`);
  if (client.account_id) redirect(`${url}?estado=vinculada`);

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(
    client.email_normalized,
    { redirectTo: `${getAppUrl()}/auth/confirm` }
  );
  if (error || !data?.user?.id) {
    console.error("Error de invitación Auth", error?.code ?? "unknown");
    redirect(`${url}?estado=error`);
  }

  // La autorización de vincular se registra aparte del correo enviado.
  const { error: recordError } = await supabase.rpc("record_client_invitation", {
    p_client_id: clientId,
    p_invited_auth_user_id: data.user.id,
  });
  if (recordError) {
    console.error("Error de registro de invitación", recordError.code);
    redirect(`${url}?estado=registro`);
  }
  redirect(`${url}?estado=enviada`);
}
