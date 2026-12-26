
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createAlumna(formData: FormData) {
  const supabase = await createClient();

  // Verificar que exista una sesión válida.
  const { data: authData, error: authError } =
    await supabase.auth.getUser();

  if (authError || !authData.user) {
    redirect("/login");
  }

  // Recuperar los campos enviados por el formulario.
  const field = (name: string) =>
    String(formData.get(name) ?? "").trim();

  const firstName = field("first_name");
  const lastName = field("last_name");
  const email = field("email").toLowerCase();
  const birthDate = field("date_of_birth");
  const nationality = field("nationality");
  const country = field("residence_country");
  const region = field("region");
  const city = field("city");
  const phone = field("phone");
  const occupation = field("occupation");
  const heightText = field("height_cm");
  const height = Number(heightText);

  // Validaciones iniciales del servidor.
  if (
    !firstName || !lastName || !email ||
    !birthDate || !nationality || !country ||
    !region || !city || !phone || !occupation ||
    !heightText ||
    !/^\d+(\.\d{1,2})?$/.test(heightText) ||
    !Number.isFinite(height) ||
    height <= 0 ||
    height > 999.99 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)
  ) {
    redirect("/dashboard/alumnas/nueva?error=invalid");
  }

  // Solicitar el alta mediante la función PostgreSQL.
  const { error } = await supabase.rpc(
    "create_client_with_assignment",
    {
      p_first_name: firstName,
      p_last_name: lastName,
      p_email: email,
      p_date_of_birth: birthDate,
      p_nationality: nationality,
      p_residence_country: country,
      p_region: region,
      p_city: city,
      p_phone: phone,
      p_height_cm: height,
      p_occupation: occupation,
    }
  );

  if (error) {
    const reason =
      error.code === "23505" ? "duplicate" : "save";

    redirect(`/dashboard/alumnas/nueva?error=${reason}`);
  }

  revalidatePath("/dashboard/alumnas");
  redirect("/dashboard/alumnas?created=1");
}