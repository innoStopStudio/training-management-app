import LoadingState from "@/app/_components/LoadingState";
import { Suspense } from "react";
import Link from "next/link";
import AccessStatus from "../_components/access/AccessStatus";
import AuthShell from "../_components/access/AuthShell";
import PasswordField from "../_components/access/PasswordField";
import LoginSubmitButton from "../_components/access/LoginSubmitButton";
import styles from "../_components/access/auth.module.css";
import { login } from "./actions";

type LoginPageProps = {
  searchParams: Promise<{
    error?: string | string[];
    enlace?: string | string[];
    origen?: string | string[];
  }>;
};

function LoginForm({ hasError }: { hasError: boolean }) {
  return (
    <form action={login} className={styles.form}>
      <div className={styles.field}>
        <label htmlFor="email">Correo electrónico</label>
        <input
          id="email"
          name="email"
          className={styles.input}
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="alumna@example.com"
          required
        />
      </div>

      <PasswordField
        id="password"
        name="password"
        label="Contraseña"
        autoComplete="current-password"
        placeholder="••••••••••••"
      />

      <Link href="/recuperar-acceso" className={styles.recovery}>
        ¿Olvidaste tu contraseña?
      </Link>

      {hasError && (
        <p className={styles.error} role="alert">
          No pudimos iniciar tu sesión. Revisá las credenciales.
        </p>
      )}

      <LoginSubmitButton />
    </form>
  );
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const { error, enlace, origen } = await searchParams;

  if (enlace === "activacion" || enlace === "invalido") {
    const isInvitation = enlace === "activacion" || origen === "invitacion";

    return (
      <AccessStatus
        eyebrow={isInvitation ? "Activación de cuenta" : "Recuperar acceso"}
        title={enlace === "activacion"
          ? "No pudimos activar tu cuenta"
          : "Este enlace ya no está disponible"}
        message={isInvitation
          ? "Pedile a la entrenadora que revise tu invitación y te envíe un enlace nuevo."
          : "Puede haber vencido o ya haberse utilizado. Solicitá otro para continuar."}
        icon="warning"
        action={isInvitation ? undefined : (
          <Link className={styles.button} href="/recuperar-acceso" data-primary>
            Solicitar otro enlace
          </Link>
        )}
      />
    );
  }

  return (
    <>
      <p className={styles.eyebrow}>Acceso a tu cuenta</p>
      <h1 className={styles.title}>Iniciar sesión</h1>
      <p className={styles.intro}>Ingresá con el correo y la contraseña de tu cuenta.</p>

      <LoginForm hasError={Boolean(error)} />

      <div className={styles.note}>
        <p>El acceso se habilita mediante invitación solamente.</p>
        <p>Si recibiste una, activá tu cuenta desde el enlace que llegó a tu correo.</p>
      </div>
    </>
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <AuthShell>
      <Suspense fallback={<LoadingState message="Cargando formulario…" />}>
        <LoginContent {...props} />
      </Suspense>
    </AuthShell>
  );
}
