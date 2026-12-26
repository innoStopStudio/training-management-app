"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../../alumna.module.css";
import editor from "./training-editor.module.css";
import {
  autosaveTraining,
  closeTrainingFromEditor,
  type TrainingEntry,
} from "../autosave-actions";

type Exercise = {
  id: string;
  name: string;
  instructions: string;
  tempo: string;
  demoUrl: string | null;
  sets: {
    id: string;
    number: number;
    reps: number;
    rir: number | null;
    performed: boolean;
    load: string;
    unit: "kg" | "lb";
    revision: number;
  }[];
};

type Value = {
  id: string;
  performed: boolean;
  load: string;
  unit: "kg" | "lb";
};

type PendingRequest = {
  id: string;
  entries: TrainingEntry[];
  values: Value[];
};

type Props = {
  sessionId: string;
  userId: string;
  exercises: Exercise[];
  readOnly: boolean;
};

type Problem = "invalid" | "conflict" | "closed" | "retry" | null;

const loadPattern = /^[0-9]{1,6}(\.[0-9]{1,2})?$/;

function normaliseLoad(text: string): string | null {
  const value = text.trim().replace(",", ".");
  return value === "" ? null : value;
}

function validLocalValues(value: unknown, expectedIds: Set<string>): value is Value[] {
  if (!Array.isArray(value) || value.length !== expectedIds.size) return false;
  const ids = new Set<string>();
  for (const item of value) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !expectedIds.has(item.id) ||
      ids.has(item.id) ||
      typeof item.performed !== "boolean" ||
      typeof item.load !== "string" ||
      (item.unit !== "kg" && item.unit !== "lb")
    ) return false;
    ids.add(item.id);
  }
  return true;
}

function validPendingRequest(value: unknown, expectedIds: Set<string>): value is PendingRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Partial<PendingRequest>;
  if (
    typeof request.id !== "string" ||
    !Array.isArray(request.entries) ||
    request.entries.length !== expectedIds.size ||
    !validLocalValues(request.values, expectedIds)
  ) return false;

  const ids = new Set<string>();
  for (const entry of request.entries) {
    if (
      !entry ||
      typeof entry.setId !== "string" ||
      !expectedIds.has(entry.setId) ||
      ids.has(entry.setId) ||
      typeof entry.performed !== "boolean" ||
      !Number.isSafeInteger(entry.expectedRevision) ||
      entry.expectedRevision < 0 ||
      (entry.load !== null &&
        (typeof entry.load !== "string" || !loadPattern.test(entry.load))) ||
      (entry.load === null ? entry.unit !== null :
        (entry.unit !== "kg" && entry.unit !== "lb"))
    ) return false;
    ids.add(entry.setId);
  }
  return true;
}

export default function TrainingEditor({
  sessionId,
  userId,
  exercises,
  readOnly,
}: Props) {
  const router = useRouter();
  const [values, setValues] = useState<Value[]>(() =>
    exercises.flatMap((exercise) =>
      exercise.sets.map((set) => ({
        id: set.id,
        performed: set.performed,
        load: set.load,
        unit: set.unit,
      }))
    )
  );

  const valuesRef = useRef<Value[]>(values);
  const revisionsRef = useRef(
    new Map<string, number>(
      exercises.flatMap((exercise) =>
        exercise.sets.map((set): [string, number] => [set.id, set.revision])
      )
    )
  );

  const pendingRef = useRef<PendingRequest | null>(null);
  const busyRef = useRef(false);
  const dirtyRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [online, setOnline] = useState(true);
  const [problem, setProblem] = useState<Problem>(null);
  const [status, setStatus] = useState("Sin cambios pendientes");
  const [confirmed, setConfirmed] = useState(false);

  // Copia local de cambios pendientes, separada por cuenta y sesión.
  // LogoutButton elimina las entradas tma-draft: al cerrar sesión.
  const storageKey = `tma-draft:${userId}:${sessionId}`;

  const writeCache = useCallback(() => {
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          version: 1,
          values: valuesRef.current,
          pending: pendingRef.current,
        })
      );
    } catch {
      setStatus("No pudimos guardar el respaldo local. No cierres esta página.");
    }
  }, [storageKey]);

  // Restaurar el respaldo del navegador después de la hidratación: localStorage
  // es una fuente externa que no está disponible durante el render del servidor.
  // La actualización de estado aquí es deliberada; no se añade una espera artificial.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (readOnly) {
      try { window.localStorage.removeItem(storageKey); } catch { /* no disponible */ }
      setReady(true);
      return;
    }

    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const cached = JSON.parse(raw) as {
          version?: number;
          values?: unknown;
          pending?: unknown;
        };
        const expectedIds = new Set(valuesRef.current.map((item) => item.id));
        if (
          cached.version === 1 &&
          validLocalValues(cached.values, expectedIds)
        ) {
          valuesRef.current = cached.values;
          setValues(cached.values);
          pendingRef.current = validPendingRequest(cached.pending, expectedIds)
            ? cached.pending
            : null;
          dirtyRef.current = true;
          setDirty(true);
          setRecovering(true);
          setStatus("Cambios locales recuperados: revisalos antes de guardar");
        }
      }
    } catch {
      setStatus("No pudimos leer los cambios guardados en este navegador");
    }
    setReady(true);
  }, [readOnly, storageKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Los eventos 'online' y 'offline' son señales, no confirmaciones del servidor.
  useEffect(() => {
    function updateConnection() {
      const connected = navigator.onLine;
      setOnline(connected);
      if (connected) {
        setProblem((previous) => previous === "retry" ? null : previous);
      }
    }
    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  function updateValue(id: string, change: Partial<Value>) {
    const updated = valuesRef.current.map((item) => {
      if (item.id !== id) return item;
      const next = { ...item, ...change };
      if (!next.performed) next.load = "";
      return next;
    });
    valuesRef.current = updated;
    setValues(updated);
    dirtyRef.current = true;
    setDirty(true);
    setStatus("Cambios pendientes de guardar");
    setProblem((current) => current === "invalid" ? null : current);
    writeCache();
  }

  const buildEntries = useCallback((): TrainingEntry[] => {
    return valuesRef.current.map((item) => {
      const load = normaliseLoad(item.load);
      return {
        setId: item.id,
        performed: item.performed,
        load,
        unit: load === null ? null : item.unit,
        expectedRevision: revisionsRef.current.get(item.id) ?? 0,
      };
    });
  }, []);

  const save = useCallback(async (): Promise<boolean> => {
    if (readOnly || busyRef.current) return false;
    if (!dirtyRef.current && !pendingRef.current) return true;

    if (!navigator.onLine) {
      setOnline(false);
      setStatus("Sin conexión: cambios guardados solo en este dispositivo");
      return false;
    }

    let request = pendingRef.current;
    if (!request) {
      const entries = buildEntries();
      if (entries.some((entry) =>
        (entry.load !== null &&
          (!loadPattern.test(entry.load) || !entry.performed)) ||
        (entry.load === null && entry.unit !== null)
      )) {
        setProblem("invalid");
        setStatus("Hay pesos inválidos. Corregilos para continuar.");
        return false;
      }

      request = {
        id: crypto.randomUUID(),
        entries,
        values: valuesRef.current.map((item) => ({ ...item })),
      };
      pendingRef.current = request;
      writeCache();
    }

    busyRef.current = true;
    setSaving(true);
    setStatus("Guardando...");

    try {
      const response = await autosaveTraining(
        sessionId,
        request.id,
        request.entries
      );

      if (!response.ok) {
        if (response.reason === "conflict") {
          setProblem("conflict");
          setStatus("Conflicto: otros datos se guardaron antes");
        } else if (response.reason === "closed") {
          setProblem("closed");
          setStatus("La sesión ya no admite cambios");
        } else {
          setProblem("retry");
          setStatus("Guardado no confirmado. Reintentá.");
        }
        writeCache();
        return false;
      }

      for (const item of response.revisions) {
        revisionsRef.current.set(item.setId, item.revision);
      }
      pendingRef.current = null;

      // Si la alumna modificó algo mientras se enviaba, queda pendiente.
      const hasNewChanges =
        JSON.stringify(valuesRef.current) !== JSON.stringify(request.values);
      dirtyRef.current = hasNewChanges;
      setDirty(hasNewChanges);
      setProblem(null);

      if (hasNewChanges) {
        writeCache();
        setStatus("Cambios nuevos pendientes de guardar");
      } else {
        try { window.localStorage.removeItem(storageKey); } catch { /* no disponible */ }
        setStatus("Guardado en PostgreSQL");
      }
      return !hasNewChanges;
    } catch {
      // Si se perdió la respuesta, reintentar con el MISMO requestId.
      setProblem("retry");
      setStatus("Conexión interrumpida. Guardado sin confirmar.");
      writeCache();
      return false;
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }, [buildEntries, readOnly, sessionId, storageKey, writeCache]);

  // Esperar una pequeña pausa tras modificar cualquier dato.
  useEffect(() => {
    if (
      !ready || readOnly || !dirty || recovering ||
      !online || saving || closing || problem
    ) return;

    const timer = window.setTimeout(() => { void save(); }, 1200);
    return () => window.clearTimeout(timer);
  }, [ready, readOnly, dirty, recovering, online, saving, closing, problem, values, save]);

  async function finish() {
    if (!ready || !confirmed || busyRef.current || closing || recovering) return;
    if (!navigator.onLine) {
      setOnline(false);
      setStatus("Necesitás conexión para finalizar el entrenamiento");
      return;
    }
    if (problem === "conflict" || problem === "closed" || problem === "invalid") {
      setStatus("Resolvé el problema de guardado antes de finalizar");
      return;
    }

    setClosing(true);
    try {
      const saved = await save();
      if (!saved || dirtyRef.current || pendingRef.current) {
        setStatus("No podemos cerrar: todavía hay cambios sin confirmar");
        return;
      }

      // El servidor vuelve a validar las revisiones y el cierre es atómico.
      const response = await closeTrainingFromEditor(sessionId, buildEntries());
      if (!response.ok) {
        setProblem(response.reason === "closed" ? "closed" :
          response.reason === "conflict" ? "conflict" : "retry");
        setStatus("No pudimos confirmar el cierre. Revisá la sesión.");
        return;
      }

      try { window.localStorage.removeItem(storageKey); } catch { /* no disponible */ }
      router.replace(`/alumna/entrenamiento/${sessionId}?closed=1`);
      router.refresh();
    } catch {
      setStatus("No sabemos si se confirmó el cierre. Actualizá la página.");
    } finally {
      setClosing(false);
    }
  }

  function currentValue(id: string) {
    return values.find((item) => item.id === id);
  }

  const performedCount = values.filter((value) => value.performed).length;
  const remainingCount = values.length - performedCount;
  const statusTone = problem === "closed" || problem === "conflict" || problem === "invalid"
    ? "critical"
    : !online || dirty || recovering || problem === "retry"
      ? "warning"
      : status === "Guardado en PostgreSQL" ? "good" : undefined;

  return (
    <section id={`registro-${sessionId}`} className={`${editor.editor} ${styles.anchor}`} aria-labelledby={`registro-titulo-${sessionId}`}>
      <header>
        <p className={styles.eyebrow}>{readOnly ? "Solo lectura" : "Registro de la sesión"}</p>
        <h2 id={`registro-titulo-${sessionId}`} className={styles.sectionTitle}>
          {readOnly ? "Resultados registrados" : "Series y cargas"}
        </h2>
        {!readOnly && (
          <p className={styles.muted}>
            Marcá las series realizadas. Podés registrar la carga y su unidad, o dejar el peso sin informar.
          </p>
        )}
      </header>

      {!readOnly && (
        <div className={styles.notice} data-tone={statusTone}>
          <div role="status" aria-live="polite">
            <strong>
              {!online ? "Sin conexión" : status === "Guardado en PostgreSQL" ? "Guardado" : status}
            </strong>
            {dirty && <p>Hay cambios que todavía no están confirmados en la base de datos.</p>}
          </div>

          {recovering && (
            <div>
              <p>Recuperamos cambios de este navegador. Revisalos antes de enviarlos.</p>
              <div className={styles.actions}>
                <button className={styles.button} type="button" onClick={() => {
                  setRecovering(false);
                  setProblem(null);
                  void save();
                }}>
                  Recuperar y guardar
                </button>
                <button className={styles.button} type="button" onClick={() => {
                  try { window.localStorage.removeItem(storageKey); } catch { /* no disponible */ }
                  window.location.reload();
                }}>
                  Descartar cambios locales
                </button>
              </div>
            </div>
          )}

          {problem === "invalid" && (
            <p role="alert">Revisá el peso ingresado: no puede ser negativo y admite hasta dos decimales.</p>
          )}
          {problem === "conflict" && (
            <p role="alert">
              Otra pestaña o dispositivo guardó datos más recientes.
              No los sobrescribimos. Conservamos los cambios locales para revisarlos.
            </p>
          )}
          {problem === "closed" && (
            <p role="alert">El entrenamiento ya está cerrado. Actualizá para verlo.</p>
          )}
          {problem === "retry" && (
            <p role="alert">El último guardado no está confirmado. Podés reintentar.</p>
          )}

          <div className={styles.actions}>
            {!recovering && (
              <button
                className={styles.button}
                type="button"
                disabled={!ready || saving || closing || !dirty || problem === "conflict" || problem === "closed"}
                onClick={() => {
                  setProblem(null);
                  void save();
                }}
              >
                {saving ? "Guardando..." : "Guardar ahora"}
              </button>
            )}
            <a className={styles.button} href={`#revision-cierre-${sessionId}`}>
              Revisar y finalizar
            </a>
          </div>
        </div>
      )}

      {exercises.map((exercise, index) => (
        <article key={exercise.id} className={styles.card}>
          <p className={styles.eyebrow}>Ejercicio {index + 1} de {exercises.length}</p>
          <h3 className={styles.cardTitle}>{exercise.name}</h3>
          {exercise.instructions && <p className={styles.muted}>{exercise.instructions}</p>}
          <div className={styles.badgeRow}>
            {exercise.tempo && <span className={styles.badge}>Tempo: {exercise.tempo}</span>}
            <span className={styles.badge}>{exercise.sets.length} {exercise.sets.length === 1 ? "serie" : "series"}</span>
          </div>

          {exercise.demoUrl && (
            <a className={styles.button} href={exercise.demoUrl} target="_blank" rel="noopener noreferrer">
              Ver demostración
            </a>
          )}

          <div className={editor.sets}>
            {exercise.sets.map((set) => {
              const value = currentValue(set.id);
              if (!value) return null;

              return (
                <fieldset key={set.id} className={editor.series} data-performed={value.performed}>
                  <legend>Serie {set.number}</legend>
                  <p className={editor.prescription}>
                    {set.reps} repeticiones pautadas
                    {set.rir !== null ? ` — RIR ${set.rir}` : ""}
                  </p>

                  {readOnly ? (
                    <div className={styles.badgeRow}>
                      <span className={styles.badge} data-tone={value.performed ? "good" : undefined}>
                        {value.performed ? "Realizada" : "No realizada"}
                      </span>
                      {value.performed && (
                        <span className={styles.badge}>
                          {value.load === "" ? "Carga sin informar" : `${value.load} ${value.unit}`}
                        </span>
                      )}
                    </div>
                  ) : (
                    <>
                      <label className={editor.check}>
                        <input
                          type="checkbox"
                          checked={value.performed}
                          disabled={!ready || closing}
                          onChange={(event) => updateValue(set.id, {
                            performed: event.target.checked,
                          })}
                        />
                        Serie realizada
                      </label>
                      <div className={editor.fields}>
                        <div>
                          <label htmlFor={`load-${sessionId}-${set.id}`}>Peso utilizado (opcional)</label>
                          <input
                            id={`load-${sessionId}-${set.id}`}
                            type="text"
                            inputMode="decimal"
                            value={value.load}
                            disabled={!ready || closing}
                            placeholder="Ej.: 12,5"
                            onChange={(event) => updateValue(set.id, {
                              load: event.target.value,
                              performed: event.target.value.trim() !== ""
                                ? true
                                : value.performed,
                            })}
                          />
                        </div>
                        <div>
                          <label htmlFor={`unit-${sessionId}-${set.id}`}>Unidad</label>
                          <select
                            id={`unit-${sessionId}-${set.id}`}
                            value={value.unit}
                            disabled={!ready || closing}
                            onChange={(event) => updateValue(set.id, {
                              unit: event.target.value as "kg" | "lb",
                            })}
                          >
                            <option value="kg">kg</option>
                            <option value="lb">lb</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}
                </fieldset>
              );
            })}
          </div>
        </article>
      ))}

      {!readOnly && (
        <section
          id={`revision-cierre-${sessionId}`}
          className={`${styles.card} ${styles.anchor}`}
          aria-labelledby={`revision-cierre-titulo-${sessionId}`}
        >
          <p className={styles.eyebrow}>Revisión y cierre</p>
          <h2 id={`revision-cierre-titulo-${sessionId}`} className={styles.sectionTitle}>Revisá tu entrenamiento</h2>
          <div className={styles.badgeRow}>
            <span className={styles.badge} data-tone="good">Series realizadas: {performedCount}</span>
            <span className={styles.badge}>Series no marcadas: {remainingCount}</span>
          </div>
          <p className={styles.muted}>
            {performedCount === 0
              ? "Si finalizás ahora, la sesión quedará cerrada sin series realizadas."
              : remainingCount > 0
                ? "Podés cerrar con series sin realizar. Se conservarán las que registraste."
                : "Marcaste como realizadas todas las series de esta sesión."}
          </p>
          <p className={styles.muted}>
            El cierre se confirma después de guardar los resultados en el servidor. Una vez finalizado, ya no se puede editar.
          </p>
          {!online && (
            <p className={editor.closeReminder}>
              Sin conexión no podemos confirmar el cierre. Podés seguir registrando y volver cuando tengas conexión.
            </p>
          )}
          <label className={editor.check}>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={!ready || closing}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            Confirmo que quiero finalizar.
          </label>
          <div className={styles.actions}>
            <button
              className={styles.button}
              data-primary="true"
              type="button"
              disabled={
                !ready || !confirmed || !online || saving || closing || recovering ||
                problem === "conflict" || problem === "closed" || problem === "invalid"
              }
              onClick={() => void finish()}
            >
              {closing ? "Finalizando..." : "Guardar y finalizar entrenamiento"}
            </button>
            <a className={styles.button} href={`#registro-${sessionId}`}>Volver al registro</a>
          </div>
        </section>
      )}
    </section>
  );
}
