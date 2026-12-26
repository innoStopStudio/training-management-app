
"use server";

import { requireActiveUser } from "@/lib/auth/active-user";

export type TrainingEntry = {
  setId: string;
  performed: boolean;
  load: string | null;
  unit: "kg" | "lb" | null;
  expectedRevision: number;
};

type Revision = {
  setId: string;
  revision: number;
};

export type SaveResponse =
  | { ok: true; revisions: Revision[] }
  | {
      ok: false;
      reason: "invalid" | "conflict" | "closed" | "error";
    };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validEntries(entries: TrainingEntry[]): boolean {
  if (
    !Array.isArray(entries) ||
    entries.length === 0 ||
    entries.length > 200
  ) {
    return false;
  }

  const ids = new Set<string>();

  for (const entry of entries) {
    if (
      !uuidPattern.test(entry.setId) ||
      ids.has(entry.setId) ||
      typeof entry.performed !== "boolean" ||
      !Number.isSafeInteger(entry.expectedRevision) ||
      entry.expectedRevision < 0
    ) {
      return false;
    }

    ids.add(entry.setId);

    if (entry.load === null) {
      if (entry.unit !== null) return false;
    } else {
      if (
        typeof entry.load !== "string" ||
        !/^[0-9]{1,6}(\.[0-9]{1,2})?$/.test(entry.load) ||
        !entry.performed ||
        !["kg", "lb"].includes(entry.unit ?? "")
      ) {
        return false;
      }
    }
  }

  return true;
}

function classifyError(message: string): SaveResponse {
  if (/desactualizados|conflicto/i.test(message)) {
    return { ok: false, reason: "conflict" };
  }

  if (/cerrad[ao]|no autorizada/i.test(message)) {
    return { ok: false, reason: "closed" };
  }

  return { ok: false, reason: "error" };
}

export async function autosaveTraining(
  sessionId: string,
  requestId: string,
  entries: TrainingEntry[]
): Promise<SaveResponse> {
  if (
    !uuidPattern.test(sessionId) ||
    !uuidPattern.test(requestId) ||
    !validEntries(entries)
  ) {
    return { ok: false, reason: "invalid" };
  }

  const { supabase, role } = await requireActiveUser();

  if (role !== "client") {
    return { ok: false, reason: "error" };
  }

  const { data, error } = await supabase.rpc(
    "save_training_results_once",
    {
      p_session_id: sessionId,
      p_request_id: requestId,
      p_entries: entries,
    }
  );

  if (error) {
    return classifyError(error.message);
  }

  if (!Array.isArray(data)) {
    return { ok: false, reason: "error" };
  }

  const revisions = data as Revision[];

  if (
    revisions.length !== entries.length ||
    !revisions.every(
      (item) =>
        uuidPattern.test(item.setId) &&
        Number.isSafeInteger(item.revision) &&
        item.revision > 0
    )
  ) {
    return { ok: false, reason: "error" };
  }

  return { ok: true, revisions };
}

export async function closeTrainingFromEditor(
  sessionId: string,
  entries: TrainingEntry[]
): Promise<
  | { ok: true }
  | { ok: false; reason: "invalid" | "conflict" | "closed" | "error" }
> {
  if (
    !uuidPattern.test(sessionId) ||
    !validEntries(entries)
  ) {
    return { ok: false, reason: "invalid" };
  }

  const { supabase, role } = await requireActiveUser();

  if (role !== "client") {
    return { ok: false, reason: "error" };
  }

  const { error } = await supabase.rpc(
    "finish_training_session",
    {
      p_session_id: sessionId,
      p_entries: entries,
      p_confirmed: true,
    }
  );

  if (error) {
    return classifyError(error.message);
  }

  return { ok: true };
}