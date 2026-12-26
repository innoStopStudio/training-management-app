"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";

export type DraftSaveState = { error: string };

export async function saveDraft(
  draftId: string,
  expectedUpdatedAt: string,
  _previous: DraftSaveState,
  formData: FormData
): Promise<DraftSaveState> {
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    redirect("/dashboard");
  }

  const field = (key: string) =>
    String(formData.get(key) ?? "").trim();

  const name = field("routine_name");

  // Reconstruir los datos del formulario.
  const days = formData.getAll("day_id").map((rawDayId) => {
    const dayId = String(rawDayId);

    const exercises = formData
      .getAll(`exercise_id_${dayId}`)
      .map((rawExerciseId) => {
        const exerciseId = String(rawExerciseId);

        const sets = formData
          .getAll(`set_id_${exerciseId}`)
          .map((rawSetId) => {
            const setId = String(rawSetId);

            return {
              id: setId,
              reps: field(`reps_${setId}`),
              rir: field(`rir_${setId}`),
            };
          });

        return {
          id: exerciseId,
          tempo: field(`tempo_${exerciseId}`),
          sets,
        };
      });

    return {
      id: dayId,
      label: field(`day_${dayId}`),
      exercises,
    };
  });

  const { error } = await supabase.rpc(
    "save_routine_draft_changes",
    {
      p_draft_id: draftId,
      p_expected_updated_at: expectedUpdatedAt,
      p_name: name,
      p_days: days,
      p_remove_days: formData.getAll("removed_day_id").map(String),
      p_remove_exercises: formData.getAll("removed_exercise_id").map(String),
      p_remove_sets: formData.getAll("removed_set_id").map(String),
    }
  );

  if (error) {
    console.error("Error al guardar borrador:", error.code);

    return {
      error: error.code === "40001"
        ? "El borrador ya cambió en otra ventana. Actualizá esta página y revisá la última versión guardada."
        : "No pudimos guardar los cambios. Revisá los datos y volvé a intentarlo.",
    };
  }

  revalidatePath("/dashboard/borradores");
  revalidatePath(`/dashboard/borradores/${draftId}`);

  redirect(`/dashboard/borradores/${draftId}?saved=1`);
}