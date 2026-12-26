import Link from "next/link";
import AuthShell from "./_components/access/AuthShell";
import styles from "./_components/access/auth.module.css";
import home from "./page.module.css";

export default function Home() {
  return (
    <AuthShell compact>
      <h1 className={styles.title}>Training Management App</h1>
      <p className={styles.intro}>
        Consultá tus rutinas, registrá tus entrenamientos y gestioná el seguimiento desde un único lugar.
      </p>
      <div className={home.actions}>
        <Link className={styles.button} href="/login">Iniciar sesión</Link>
        <p className={home.note}>El acceso a la aplicación se habilita mediante invitación.</p>
      </div>
    </AuthShell>
  );
}
