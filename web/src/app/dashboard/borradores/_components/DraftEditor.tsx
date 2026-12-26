"use client";

import Link from "next/link";


import { useActionState, useState, type ChangeEvent } from "react";
import type { DraftSaveState } from "../actions";
import styles from "../../coach-workspace.module.css";

type DraftSet = {
  id: string;
  prescribed_reps: number;
  rir: number | null;
};

type DraftExercise = {
  id: string;
  exercise_name_snapshot: string;
  instructions_snapshot: string | null;
  tempo: string;
  sets: DraftSet[];
};

export type DraftEditorDay = {
  id: string;
  label: string;
  exercises: DraftExercise[];
};

type Props = {
  routineName: string;
  initialDays: DraftEditorDay[];
  saveAction: (state: DraftSaveState, formData: FormData) => Promise<DraftSaveState>;
  publishAction: (formData: FormData) => Promise<void>;
  saved: boolean;
  publishFailed: boolean;
};

export default function DraftEditor({
  routineName,
  initialDays,
  saveAction,
  publishAction,
  saved,
  publishFailed,
}: Props) {
  const [days, setDays] = useState(initialDays);
  const [dirty, setDirty] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [removal, setRemoval] = useState("");
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState(saveAction, { error: "" });
  const cannotPublish = dirty || pending || Boolean(state.error);

  // Enviar las bajas explícitas. Omitir un hijo si se quita el padre.
  const removedDays: string[] = [];
  const removedExercises: string[] = [];
  const removedSets: string[] = [];
  for (const originalDay of initialDays) {
    const day = days.find(({ id }) => id === originalDay.id);
    if (!day) {
      removedDays.push(originalDay.id);
      continue;
    }
    for (const originalItem of originalDay.exercises) {
      const item = day.exercises.find(({ id }) => id === originalItem.id);
      if (!item) {
        removedExercises.push(originalItem.id);
        continue;
      }
      for (const set of originalItem.sets) {
        if (!item.sets.some(({ id }) => id === set.id)) removedSets.push(set.id);
      }
    }
  }

  function editField(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.currentTarget;
    setEdits((current) => ({ ...current, [name]: value }));
    markDirty();
  }

  function markDirty() {
    setDirty(true);
    setConfirmed(false);
  }

  function removeDay(dayId: string, number: number) {
    setDays((current) =>
      current.length > 1 ? current.filter((day) => day.id !== dayId) : current
    );
    setRemoval(`Quitaste el día ${number} del borrador. Guardá para aplicar el cambio.`);
    markDirty();
  }

  function removeExercise(dayId: string, exerciseId: string, name: string) {
    setDays((current) => current.map((day) =>
      day.id === dayId && day.exercises.length > 1
        ? { ...day, exercises: day.exercises.filter((item) => item.id !== exerciseId) }
        : day
    ));
    setRemoval(`Quitaste ${name} del borrador. Guardá para aplicar el cambio.`);
    markDirty();
  }

  function removeSet(dayId: string, exerciseId: string, setId: string, number: number) {
    setDays((current) => current.map((day) =>
      day.id === dayId
        ? {
            ...day,
            exercises: day.exercises.map((item) =>
              item.id === exerciseId && item.sets.length > 1
                ? { ...item, sets: item.sets.filter((set) => set.id !== setId) }
                : item
            ),
          }
        : day
    ));
    setRemoval(`Quitaste la serie ${number} del borrador. Guardá para aplicar el cambio.`);
    markDirty();
  }

  return (
    <div className={styles.editorLayout}>
      <form action={formAction} onSubmit={markDirty} aria-label="Editar borrador">
        {saved && !cannotPublish && <p role="status">Borrador guardado correctamente.</p>}
        {removedDays.map((id) => <input key={id} type="hidden" name="removed_day_id" value={id} />)}
        {removedExercises.map((id) => <input key={id} type="hidden" name="removed_exercise_id" value={id} />)}
        {removedSets.map((id) => <input key={id} type="hidden" name="removed_set_id" value={id} />)}
        <div className={styles.panel}>
          <div>
            <label htmlFor="routine_name">Nombre de la rutina</label>
            <input
              id="routine_name"
              name="routine_name"
              value={edits.routine_name ?? routineName}
              onChange={editField}
              readOnly={pending}
              maxLength={120}
              required
            />
          </div>
          <p className={styles.muted}>
            Podés quitar días, ejercicios y series. Dejá al menos un día, un ejercicio por día y una serie por ejercicio.
          </p>
          {removal && <p role="status">{removal}</p>}
        </div>

        {days.map((day, dayIndex) => (
          <fieldset className={styles.day} key={day.id}>
            <legend>Día {dayIndex + 1}</legend>
            <input type="hidden" name="day_id" value={day.id} />
            <div>
              <label htmlFor={`day_${day.id}`}>Nombre del día</label>
              <input
                id={`day_${day.id}`}
                name={`day_${day.id}`}
                value={edits[`day_${day.id}`] ?? day.label}
                onChange={editField}
                readOnly={pending}
                maxLength={80}
                required
              />
            </div>
            {day.exercises.map((item, itemIndex) => (
              <section className={styles.card} key={item.id} aria-labelledby={`title_${item.id}`}>
                <input type="hidden" name={`exercise_id_${day.id}`} value={item.id} />
                <h3 id={`title_${item.id}`}>{itemIndex + 1}. {item.exercise_name_snapshot}</h3>
                <p className={styles.instructions}>{item.instructions_snapshot}</p>

                <div>
                  <label htmlFor={`tempo_${item.id}`}>Tempo</label>
                  <input
                    id={`tempo_${item.id}`}
                    name={`tempo_${item.id}`}
                    value={edits[`tempo_${item.id}`] ?? item.tempo}
                    onChange={editField}
                    readOnly={pending}
                    maxLength={80}
                    required
                  />
                </div>

                <h4>Series</h4>
                {item.sets.map((set, setIndex) => (
                  <div key={set.id} className={styles.series} role="group" aria-label={`Serie ${setIndex + 1}`}>
                    <input type="hidden" name={`set_id_${item.id}`} value={set.id} />
                    <strong>Serie {setIndex + 1}</strong>
                    <div>
                      <label htmlFor={`reps_${set.id}`}>Repeticiones</label>
                      <input
                        id={`reps_${set.id}`}
                        name={`reps_${set.id}`}
                        type="number"
                        min="1"
                        max="1000"
                        step="1"
                        value={edits[`reps_${set.id}`] ?? String(set.prescribed_reps)}
                        onChange={editField}
                        readOnly={pending}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`rir_${set.id}`}>RIR (opcional)</label>
                      <input
                        id={`rir_${set.id}`}
                        name={`rir_${set.id}`}
                        type="number"
                        min="0"
                        max="99.9"
                        step="0.1"
                        value={edits[`rir_${set.id}`] ?? String(set.rir ?? "")}
                        onChange={editField}
                        readOnly={pending}
                      />
                    </div>
                    {item.sets.length > 1 && (
                      <div className={styles.actions} style={{ gridColumn: "1 / -1" }}>
                        <button type="button" disabled={pending} onClick={() => removeSet(day.id, item.id, set.id, setIndex + 1)}>
                          Quitar serie
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {day.exercises.length > 1 && (
                  <button type="button" disabled={pending} onClick={() => removeExercise(day.id, item.id, item.exercise_name_snapshot)}>
                    Quitar ejercicio
                  </button>
                )}
              </section>
            ))}
            {days.length > 1 && (
              <button type="button" disabled={pending} onClick={() => removeDay(day.id, dayIndex + 1)}>
                Quitar día
              </button>
            )}
          </fieldset>
        ))}

        {state.error && <p role="alert">{state.error}</p>}
        <div className={styles.actions}>
          <button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar cambios del borrador"}
          </button>
          <Link className={styles.button} href="/dashboard/borradores">Cancelar</Link>
        </div>
      </form>

      <section id="publicacion" className={`${styles.panel} ${styles.publication}`}>
        <h2>Revisar y publicar</h2>
        <p>Al publicar, se creará la versión fija de la rutina y el borrador dejará de estar pendiente.</p>
        {cannotPublish && <p role="status">Guardá los cambios del borrador antes de publicar.</p>}
        {publishFailed && (
          <p role="alert">
            No pudimos publicar la rutina. Verificá que el borrador esté actualizado. De otro modo, es probable que la alumna tenga un entrenamiento abierto en este momento. Podés esperar a que lo termine.
          </p>
        )}

        <form action={publishAction} onSubmit={(event) => { if (cannotPublish) event.preventDefault(); }}>
          <label>
            <input
              type="checkbox"
              name="confirmed"
              required
              disabled={cannotPublish}
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            Revisé los datos y confirmo la publicación.
          </label>
          <button type="submit" disabled={cannotPublish}>Publicar rutina</button>
        </form>
      </section>
    </div>
  );
}
