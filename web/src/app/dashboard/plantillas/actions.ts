
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireActiveUser } from "@/lib/auth/active-user";

export type TemplateFormState = {
  message: string;
};

export async function createTemplate(
  _previousState: TemplateFormState,
  formData: FormData
): Promise<TemplateFormState> {
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    return { message: "Acción no autorizada." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const daysText = String(formData.get("days_json") ?? "");

  if (
    !name ||
    name.length > 120 ||
    daysText.length > 50000
  ) {
    return { message: "Revisá los datos de la plantilla." };
  }

  let days: unknown;

  try {
    days = JSON.parse(daysText);
  } catch {
    return { message: "La estructura de la plantilla es inválida." };
  }

  if (!Array.isArray(days) || days.length === 0) {
    return { message: "Agregá al menos un día." };
  }

  const { error } = await supabase.rpc(
    "create_training_template",
    {
      p_name: name,
      p_days: days,
    }
  );

  if (error) {
    console.error("Error al crear plantilla:", error.code);

    return {
      message:
        "No pudimos guardar la plantilla. Revisá sus datos.",
    };
  }

  revalidatePath("/dashboard/plantillas");
  redirect("/dashboard/plantillas?created=1");
}

export async function createRoutineDraftFromTemplate(
  formData: FormData
) {
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    redirect("/dashboard");
  }

  const templateId = String(
    formData.get("template_id") ?? ""
  );

  const clientId = String(
    formData.get("client_id") ?? ""
  );

  const { data: draftId, error } = await supabase.rpc(
    "copy_template_to_draft",
    {
      p_template_id: templateId,
      p_client_id: clientId,
    }
  );

  if (error || !draftId) {
    redirect(
      `/dashboard/plantillas/${encodeURIComponent(templateId)}?copyError=1`
    );
  }

  revalidatePath("/dashboard/borradores");
  redirect(`/dashboard/borradores/${draftId}`);
}

// Actualización transaccional: solo la entrenadora, control de concurrencia por updated_at.
export async function updateTemplate(
  templateId: string,
  expectedUpdatedAt: string,
  _previousState: TemplateFormState,
  formData: FormData
): Promise<TemplateFormState> {
  const { supabase, role } = await requireActiveUser();
  if (role !== "coach") return { message: "Acción no autorizada." };
  const name = String(formData.get("name") ?? "").trim();
  const daysText = String(formData.get("days_json") ?? "");
  if (!name || name.length > 120 || daysText.length > 50000) return { message: "Revisá los datos de la plantilla." };
  let days: unknown;
  try { days = JSON.parse(daysText); }
  catch { return { message: "La estructura de la plantilla es inválida." }; }
  if (!Array.isArray(days) || days.length === 0) return { message: "Agregá al menos un día." };
  const { error } = await supabase.rpc("update_training_template", {
    p_template_id: templateId,
    p_expected_updated_at: expectedUpdatedAt,
    p_name: name,
    p_days: days,
  });
  if (error) {
    console.error("Error al actualizar plantilla", error.code);
    return { message: "No pudimos guardar la plantilla. Revisá los campos o recargá la página si cambió en otra pestaña." };
  }
  revalidatePath("/dashboard/plantillas");
  revalidatePath(`/dashboard/plantillas/${templateId}`);
  redirect(`/dashboard/plantillas/${templateId}?updated=1`);
}
