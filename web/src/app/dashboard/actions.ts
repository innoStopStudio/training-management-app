"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function logout() {
  const supabase = await createClient();

  // Cierra solo esta sesión. Las demás sesiones no se revocan aquí.
  const { error } = await supabase.auth.signOut({ scope: "local" });

  if (error) {
    throw new Error("No se pudo cerrar la sesión.");
  }

  revalidatePath("/", "layout");
  redirect("/login");
}
