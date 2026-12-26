import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/auth/app-url";

export async function GET(request: NextRequest) {
  if (process.env.DEMO_MODE === "true") {
    return new NextResponse("La confirmación por correo está deshabilitada en esta demostración.", { status: 404 });
  }

  // La URL destino se decide en el servidor para evitar open redirects.
  const appUrl = getAppUrl();
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const errorUrl = new URL("/login?enlace=invalido", appUrl);

  if (type === "invite") {
    errorUrl.searchParams.set("origen", "invitacion");
  }

  if (!tokenHash || (type !== "invite" && type !== "recovery")) {
    return NextResponse.redirect(errorUrl);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  });

  if (error) return NextResponse.redirect(errorUrl);

  if (type === "invite") {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.redirect(errorUrl);

    // Colaboradoras: Rol asignado técnicamente en
    // user_profile. Nunca obtener el rol desde el enlace.
    const { data: profile } = await supabase
      .from("user_profile")
      .select("role, status")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (!(profile?.role === "collaborator" && profile.status === "active")) {
      // Alumnas: solo vínculo tras correo verificado e
      // invitación previa autorizada por la entrenadora.
      const { error: activationError } = await supabase.rpc("activate_invited_client");
      if (activationError) {
        await supabase.auth.signOut({ scope: "local" });
        return NextResponse.redirect(new URL("/login?enlace=activacion", appUrl));
      }
    }
  }

  const nextUrl = new URL("/establecer-clave", appUrl);
  if (type === "invite") {
    nextUrl.searchParams.set("modo", "invitacion");
  }

  return NextResponse.redirect(nextUrl);
}
