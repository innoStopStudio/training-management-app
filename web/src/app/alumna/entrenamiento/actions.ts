
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireActiveUser } from "@/lib/auth/active-user";

type TrainingEntry = {
  setId: string;
  performed: boolean;
  load: string | null;
  unit: "kg" | "lb" | null;
  expectedRevision: number;
};

// Compartir la validación entre guardar y cerrar.
function readEntries(
  formData: FormData
): TrainingEntry[] | null {
  const setIds = formData.getAll("set_id").map(String);

  if (
    setIds.length === 0 ||
    setIds.length > 200 ||
    new Set(setIds).size !== setIds.length
  ) {
    return null;
  }

  const entries: TrainingEntry[] = [];

  for (const setId of setIds) {
    const performed =
      formData.get(`performed_${setId}`) === "on";

    const load = String(
      formData.get(`load_${setId}`) ?? ""
    ).trim().replace(",", ".");

    const unit = String(
      formData.get(`unit_${setId}`) ?? "kg"
    );

    const revisionText = String(
      formData.get(`revision_${setId}`) ?? ""
    );

    if (
      (load !== "" &&
        !/^[0-9]{1,6}(\.[0-9]{1,2})?$/.test(load)) ||
      (load !== "" && !performed) ||
      !["kg", "lb"].includes(unit) ||
      !/^(0|[1-9][0-9]*)$/.test(revisionText) ||
      !Number.isSafeInteger(Number(revisionText))
    ) {
      return null;
    }

    entries.push({
      setId,
      performed,
      load: load === "" ? null : load,
      unit: load === "" ? null : unit as "kg" | "lb",
      expectedRevision: Number(revisionText),
    });
  }

  return entries;
}

// Guardar sin cerrar.
export async function saveTrainingResults(
  sessionId: string,
  formData: FormData
) {
  const { supabase, role } = await requireActiveUser();

  if (role !== "client") {
    redirect("/alumna");
  }

  const backUrl = `/alumna/entrenamiento/${sessionId}`;
  const entries = readEntries(formData);

  if (!entries) {
    redirect(`${backUrl}?error=invalid`);
  }

  const { error } = await supabase.rpc(
    "save_training_results",
    {
      p_session_id: sessionId,
      p_entries: entries,
    }
  );

  if (error) {
    console.error("Error al guardar:", error.code);
    redirect(`${backUrl}?error=save`);
  }

  revalidatePath(backUrl);
  redirect(`${backUrl}?saved=1`);
}

// Guardar los últimos resultados y cerrar.
export async function finishTraining(
  sessionId: string,
  formData: FormData
) {
  const { supabase, role } = await requireActiveUser();

  if (role !== "client") {
    redirect("/alumna");
  }

  const backUrl = `/alumna/entrenamiento/${sessionId}`;

  if (formData.get("confirm_close") !== "on") {
    redirect(`${backUrl}?error=confirm`);
  }

  const entries = readEntries(formData);

  if (!entries) {
    redirect(`${backUrl}?error=invalid`);
  }

  const { error } = await supabase.rpc(
    "finish_training_session",
    {
      p_session_id: sessionId,
      p_entries: entries,
      p_confirmed: true,
    }
  );

  if (error) {
    console.error("Error al finalizar:", error.code);
    redirect(`${backUrl}?error=close`);
  }

  revalidatePath("/alumna");
  revalidatePath(backUrl);

  redirect(`${backUrl}?closed=1`);
}