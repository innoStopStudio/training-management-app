
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function login(formData: FormData) {
  const supabase = await createClient();

  const email = String(
    formData.get("email") ?? ""
  ).trim();

  const password = String(
    formData.get("password") ?? ""
  );

  if (!email || !password) {
    redirect("/login?error=1");
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    redirect("/login?error=1");
  }

  const { data: authData, error: authError } =
    await supabase.auth.getUser();

  if (authError || !authData.user) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?error=1");
  }

  const { data: profile, error: profileError } =
    await supabase
      .from("user_profile")
      .select("role")
      .eq("auth_user_id", authData.user.id)
      .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?error=1");
  }

  revalidatePath("/", "layout");

  
    if (profile.role === "client") {
      redirect("/alumna");
    }

    if (profile.role === "collaborator") {
      redirect("/colaboradora");
    }

    if (profile.role === "coach") {
      redirect("/dashboard");
    }

    // No conceder acceso por defecto a roles desconocidos.
    redirect("/login?error=access");
}