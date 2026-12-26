
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireActiveUser } from "@/lib/auth/active-user";

export async function startTrainingDay(formData: FormData) {
  const { supabase, role } = await requireActiveUser();

  if (role !== "client") {
    redirect("/dashboard");
  }

  const dayId = String(
    formData.get("version_day_id") ?? ""
  );

  const { data: sessionId, error } = await supabase.rpc(
    "start_training_day",
    {
      p_version_day_id: dayId,
    }
  );

  if (error || !sessionId) {
    redirect("/alumna?error=start");
  }

  revalidatePath("/alumna");

  redirect(`/alumna/entrenamiento/${sessionId}`);
}