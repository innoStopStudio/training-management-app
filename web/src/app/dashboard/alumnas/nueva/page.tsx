import LoadingState from "@/app/_components/LoadingState";

import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAlumna } from "./actions";
import CoachShell, { getCoachDisplayName } from "../../_components/CoachShell";
import forms from "../alumnas-forms.module.css";

type NuevaAlumnaProps = {
  searchParams: Promise<{ error?: string }>;
};

async function NuevaAlumnaContent({
  searchParams,
}: NuevaAlumnaProps) {

  await connection();
  const { error } = await searchParams;

  const supabase = await createClient();

  // Verificamos la identidad.
  const { data: authData, error: authError } =
    await supabase.auth.getUser();

  if (authError || !authData.user) {
    redirect("/login");
  }

  // Comprobamos que sea la entrenadora y esté activa.
  const { data: profile, error: profileError } =
    await supabase
      .from("user_profile")
      .select("role, status, display_name")
      .eq("auth_user_id", authData.user.id)
      .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.role !== "coach" ||
    profile.status !== "active"
  ) {
    return <main><p>Acceso restringido. No tenés permisos para acceder a esta información.</p></main>;
  }

  return (
    <CoachShell currentSection="alumnas" sectionIsPage={false} displayName={getCoachDisplayName(profile.display_name)}>
      <div className={forms.layout}>
      <Link className={forms.back} href="/dashboard/alumnas">
        Volver a Mis alumnas
      </Link>

      <h1 className={forms.title}>Nueva alumna</h1>
      <p className={forms.subtitle}>Completá los datos para crear su ficha.</p>
      
{error === "invalid" && (
  <p className={`${forms.notice} ${forms.error}`} role="alert">
    Revisá los datos ingresados. Hay campos inválidos
    o incompletos.
  </p>
)}

{error === "duplicate" && (
  <p className={`${forms.notice} ${forms.error}`} role="alert">
    Ya existe una alumna registrada con ese correo.
  </p>
)}

{error && !["invalid", "duplicate"].includes(error) && (
  <p className={`${forms.notice} ${forms.error}`} role="alert">
    No pudimos guardar la alumna. Intentá nuevamente.
  </p>
)}

      {/* Este formulario ejecuta Server Action. */}
      <form className={forms.form} action={createAlumna}>
        <fieldset className={forms.section}>
          <legend>Datos personales</legend>

          <p className={forms.field}>
            <label htmlFor="first_name">Nombre</label>
            <input
              id="first_name"
              name="first_name"
              type="text"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="last_name">Apellido</label>
            <input
              id="last_name"
              name="last_name"
              type="text"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="email">Correo electrónico</label>
            <input
              id="email"
              name="email"
              type="email"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="date_of_birth">
              Fecha de nacimiento
            </label>
            <input
              id="date_of_birth"
              name="date_of_birth"
              type="date"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="nationality">Nacionalidad</label>
            <input
              id="nationality"
              name="nationality"
              type="text"
              required
            />
          </p>
        </fieldset>

        <fieldset className={forms.section}>
          <legend>Residencia y contacto</legend>

          <p className={forms.field}>
            <label htmlFor="residence_country">
              País de residencia
            </label>
            <input
              id="residence_country"
              name="residence_country"
              type="text"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="region">Provincia o región</label>
            <input
              id="region"
              name="region"
              type="text"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="city">Ciudad</label>
            <input
              id="city"
              name="city"
              type="text"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="phone">Celular</label>
            <input
              id="phone"
              name="phone"
              type="tel"
              required
            />
          </p>
        </fieldset>

        <fieldset className={forms.section}>
          <legend>Datos complementarios</legend>

          <p className={forms.field}>
            <label htmlFor="height_cm">
              Altura (cm)
            </label>
            <input
              id="height_cm"
              name="height_cm"
              type="number"
              min="0.01"
              step="0.01"
              required
            />
          </p>

          <p className={forms.field}>
            <label htmlFor="occupation">Ocupación</label>
            <input
              id="occupation"
              name="occupation"
              type="text"
              required
            />
          </p>
        </fieldset>

        <div className={forms.actionRow}>
          <button className={forms.button} type="submit">Guardar alumna</button>
          <Link className={forms.back} href="/dashboard/alumnas">Cancelar</Link>
        </div>

      </form>
      </div>
    </CoachShell>
  );
}


export default function NuevaAlumnaPage(
  props: NuevaAlumnaProps
) {
  return (
    <Suspense fallback={<LoadingState message="Cargando formulario..." />}>
      <NuevaAlumnaContent {...props} />
    </Suspense>
  );
}