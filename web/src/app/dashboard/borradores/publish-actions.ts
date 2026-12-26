
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireActiveUser } from "@/lib/auth/active-user";

export async function publishDraft(
  draftId: string,
  expectedUpdatedAt: string,
  formData: FormData
) {
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    redirect("/dashboard");
  }

  // Exigir confirmación explícita.
  if (formData.get("confirmed") !== "on") {
    redirect(
      `/dashboard/borradores/${draftId}?publishError=1`
    );
  }

  const { data: versionId, error } = await supabase.rpc(
    "publish_routine_draft",
    {
      p_draft_id: draftId,
      p_expected_updated_at: expectedUpdatedAt,
    }
  );

  if (error || !versionId) {
    console.error(
      "No se pudo publicar la rutina:",
      error?.code
    );

    redirect(
      `/dashboard/borradores/${draftId}?publishError=1`
    );
  }

  revalidatePath("/dashboard/borradores");
  revalidatePath("/dashboard/rutinas");
  redirect(`/dashboard/rutinas/${versionId}`);
}