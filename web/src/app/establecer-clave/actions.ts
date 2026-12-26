"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type PasswordState = { error: string };

export async function setNewPassword(
  _previous: PasswordState,
  formData: FormData
): Promise<PasswordState> {
  if (process.env.DEMO_MODE === "true") {
    return { error: "El cambio de contraseña está deshabilitado en esta demostración." };
  }

  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("repeat") ?? "");

  if (password.length < 12 || password.length > 72) {
    return { error: "La contraseña debe tener más de 12 caracteres." };
  }
  if (password !== repeat) {
    return { error: "Las contraseñas no coinciden." };
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "El enlace venció. Solicitá uno nuevo." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: "No pudimos establecer la contraseña. Revisá los requisitos e intentá de nuevo." };
  }

  // Comenzar con una sesión limpia, independientemente del rol.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?clave=actualizada");
}
