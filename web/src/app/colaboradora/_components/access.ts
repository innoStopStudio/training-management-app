import type { requireActiveUser } from "@/lib/auth/active-user";

type Db = Awaited<ReturnType<typeof requireActiveUser>>["supabase"];

export const isUuid = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export function currentAssignments(supabase: Db, userId: string) {
  return supabase
    .from("responsibility_assignment")
    .select("client_id")
    .eq("responsible_user_id", userId)
    .is("ends_at", null)
    .lte("starts_at", new Date().toISOString());
}

export function assignmentForClient(supabase: Db, userId: string, clientId: string) {
  return currentAssignments(supabase, userId).eq("client_id", clientId).maybeSingle();
}

export async function collaboratorName(supabase: Db, userId: string) {
  const { data } = await supabase
    .from("user_profile")
    .select("display_name")
    .eq("auth_user_id", userId)
    .maybeSingle();
  return typeof data?.display_name === "string" ? data.display_name.trim() : "";
}
