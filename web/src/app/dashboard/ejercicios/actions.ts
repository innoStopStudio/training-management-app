
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireActiveUser } from "@/lib/auth/active-user";

function readExercise(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const instructions =
    String(formData.get("instructions") ?? "").trim();

  const demoText =
    String(formData.get("demo_url") ?? "").trim();

  const isActive = formData.get("is_active") === "on";

  let validUrl = true;

  if (demoText) {
    try {
      const url = new URL(demoText);
      validUrl =
        url.protocol === "https:" ||
        url.protocol === "http:";
    } catch {
      validUrl = false;
    }
  }

  if (
    !name ||
    name.length > 120 ||
    !instructions ||
    instructions.length > 5000 ||
    !validUrl
  ) {
    return null;
  }

  return {
    name,
    instructions,
    demo_url: demoText || null,
    is_active: isActive,
  };
}

export async function createExercise(formData: FormData) {
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    throw new Error("Acción no autorizada.");
  }

  const exercise = readExercise(formData);

  if (!exercise) {
    redirect("/dashboard/ejercicios/nuevo?error=invalid");
  }

  const { error } = await supabase
    .from("exercise")
    .insert(exercise);

  if (error) {
    redirect("/dashboard/ejercicios/nuevo?error=save");
  }

  revalidatePath("/dashboard/ejercicios");
  redirect("/dashboard/ejercicios?created=1");
}

export async function updateExercise(
  id: string,
  formData: FormData
) {
  const { supabase, role } = await requireActiveUser();

  if (role !== "coach") {
    throw new Error("Acción no autorizada.");
  }

  const exercise = readExercise(formData);

  if (!exercise) {
    redirect(
      `/dashboard/ejercicios/${id}/editar?error=invalid`
    );
  }

  const { data, error } = await supabase
    .from("exercise")
    .update({
      ...exercise,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirect(
      `/dashboard/ejercicios/${id}/editar?error=save`
    );
  }

  revalidatePath("/dashboard/ejercicios");
  redirect("/dashboard/ejercicios?updated=1");
}