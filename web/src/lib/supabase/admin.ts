import "server-only";
import { createClient } from "@supabase/supabase-js";

// Exclusivamente en código del servidor, después de comprobar el rol.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    throw new Error("Faltan variables de Supabase para operaciones administrativas.");
  }
  return createClient(url, secret, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
