import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type ApplicationRole = "coach" | "collaborator" | "client";

function isApplicationRole(value: unknown): value is ApplicationRole {
  return value === "coach" || value === "collaborator" || value === "client";
}

export async function requireActiveUser() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profile")
    .select("role, status")
    .eq("auth_user_id", authData.user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.status !== "active" ||
    !isApplicationRole(profile.role)
  ) {
    return {
      supabase,
      role: null as ApplicationRole | null,
      userId: authData.user.id,
    };
  }

  return {
    supabase,
    role: profile.role,
    userId: authData.user.id,
  };
}
