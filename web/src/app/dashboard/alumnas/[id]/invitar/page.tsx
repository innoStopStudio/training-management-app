import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/active-user";
import CoachShell, { getCoachDisplayName } from "../../../_components/CoachShell";
import forms from "../../alumnas-forms.module.css";
import { inviteClient } from "./actions";

type Props = PageProps<"/dashboard/alumnas/[id]/invitar">;

export default async function InviteClientPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { estado } = await searchParams;
  const { supabase, role, userId } = await requireActiveUser();
  if (role !== "coach") return <main><p>Acceso restringido.</p></main>;

  const [{ data: client }, { data: profile }] = await Promise.all([
    supabase.from("client_profile").select("first_name, last_name, email_normalized, account_id")
      .eq("id", id).maybeSingle(),
    supabase.from("user_profile").select("display_name").eq("auth_user_id", userId).maybeSingle(),
  ]);
  if (!client) notFound();

  const messages: Record<string, string> = {
    demo: "El envío de correos está deshabilitado en esta demostración.",
    enviada: "Invitación enviada. La alumna podrá activar su cuenta desde su bandeja de correo.",
    vinculada: "Esta ficha tiene una cuenta vinculada.",
    "no-encontrada": "No encontramos esta ficha.",
    error: "No pudimos enviar la invitación. Revisá los datos.",
    registro: "El correo se envió, pero no se registró la autorización. No uses ese enlace todavía.",
  };
  const status = typeof estado === "string" ? messages[estado] : null;

  return (
    <CoachShell currentSection="alumnas" sectionIsPage={false} displayName={getCoachDisplayName(profile?.display_name)}>
      <div className={forms.layout}>
        <Link className={forms.back} href={`/dashboard/alumnas/${id}`}>← Volver a la ficha</Link>
        <header className={forms.header}>
          <h1 className={forms.title}>Invitar alumna</h1>
          <p className={forms.subtitle}>Enviá el acceso por correo electrónico.</p>
        </header>
        <section className={forms.summary} aria-label="Alumna destinataria">
          <p><strong>{client.first_name} {client.last_name}</strong></p>
          <p>Correo: {client.email_normalized}</p>
        </section>
        {status && <p className={forms.notice} role="status">{status}</p>}
        {client.account_id ? (
          <p className={forms.notice}>La cuenta ya está vinculada. No es necesario volver a invitarla.</p>
        ) : process.env.DEMO_MODE === "true" ? (
          <p className={forms.notice}>El envío de invitaciones está deshabilitado en esta demostración.</p>
        ) : (
          <form action={inviteClient.bind(null, id)}>
            <div className={forms.actionRow}>
              <button className={forms.button} type="submit">Enviar invitación por correo</button>
              <Link className={forms.back} href={`/dashboard/alumnas/${id}`}>Cancelar</Link>
            </div>
          </form>
        )}
      </div>
    </CoachShell>
  );
}
