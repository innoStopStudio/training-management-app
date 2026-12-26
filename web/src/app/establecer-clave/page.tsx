import LoadingState from "@/app/_components/LoadingState";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import AuthShell from "../_components/access/AuthShell";
import styles from "../_components/access/auth.module.css";
import flow from "../_components/access/access-flow.module.css";
import SetPasswordForm from "./SetPasswordForm";

type SetPasswordPageProps = {
  searchParams: Promise<{ modo?: string | string[] }>;
};

async function SetPasswordContent({ searchParams }: SetPasswordPageProps) {
  const { modo } = await searchParams;
  const isInvitation = modo === "invitacion";
  let invitationEmail: string | null = null;

  // El modo solo modifica la presentación. El correo nunca viene de la URL.
  if (isInvitation) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error) invitationEmail = data.user?.email ?? null;
  }

  return (
    <>
      <p className={styles.eyebrow}>
        {isInvitation ? "Activación de cuenta" : "Recuperar acceso"}
      </p>
      <h1 className={styles.title}>
        {isInvitation ? "Creá tu contraseña" : "Creá una contraseña nueva"}
      </h1>
      <p className={styles.intro}>
        {isInvitation
          ? "Configurá tu acceso para comenzar a usar tu cuenta."
          : "Elegí una contraseña para volver a ingresar."}
      </p>

      <SetPasswordForm isInvitation={isInvitation} invitationEmail={invitationEmail} />

      {isInvitation && (
        <div className={styles.note}>
          <p>Este enlace es personal y de un solo uso.</p>
          <p>Si venció, pedile a la entrenadora que te envíe uno nuevo.</p>
        </div>
      )}
      <p className={flow.footer}>
        <Link className={flow.back} href="/login">Volver a iniciar sesión</Link>
      </p>
    </>
  );
}

export default function SetPasswordPage(props: SetPasswordPageProps) {
  return (
    <AuthShell>
      <Suspense fallback={<LoadingState message="Cargando formulario…" />}>
        <SetPasswordContent {...props} />
      </Suspense>
    </AuthShell>
  );
}
