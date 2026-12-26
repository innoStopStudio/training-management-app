"use server";

import { createClient } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/auth/app-url";

export type RecoveryState = { notice: string; error: string };

export async function requestPasswordReset(
  _previous: RecoveryState,
  formData: FormData
): Promise<RecoveryState> {
  if (process.env.DEMO_MODE === "true") {
    return { notice: "", error: "El envío de correos está deshabilitado en esta demostración." };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { notice: "", error: "Ingresá un correo válido." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getAppUrl()}/auth/confirm`,
  });

  // Mismo mensaje tanto si el correo existe como si no.
  // Supabase Auth aplica límites de envío; revisar rate limit en producción.
  if (error) {
    console.error("Fallo al solicitar recuperación", error.code);
    return {
      notice: "",
      error: "No pudimos procesar la solicitud. Intentá nuevamente.",
    };
  }

  return {
    error: "",
    notice: "Si el correo que proporcionaste corresponde a una cuenta habilitada, recibirás instrucciones para recuperar el acceso.",
  };
}
