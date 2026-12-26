"use client";
import { useState } from "react";
import { formatLoad, type DisplayUnit, type LoadUnit } from "@/lib/training/units";
import styles from "./training-history.module.css";
export type HistorySet = { id: string; number: number; prescribedReps: number; rir: number | null; performed: boolean; load: number | null; unit: LoadUnit | null };
export type HistoryExercise = { id: string; name: string; instructions: string; tempo: string; executionStatus: string; sets: HistorySet[] };
export default function TrainingHistoryResults({ exercises }: { exercises: HistoryExercise[] }) {
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>("original");
  return (
    <section aria-label="Resultados del entrenamiento">
      <div className={styles.unit}>
        <label htmlFor="display-unit">Visualizar cargas en</label>
        <select id="display-unit" value={displayUnit} onChange={event => setDisplayUnit(event.target.value as DisplayUnit)}>
          <option value="original">Unidad original</option><option value="kg">Kilogramos (kg)</option><option value="lb">Libras (lb)</option>
        </select>
      </div>
      {exercises.map(exercise => <article key={exercise.id} className={styles.detailCard}>
        <h2>{exercise.name}</h2>
        <p>{exercise.instructions}</p><p>Tempo: {exercise.tempo}</p>
        {exercise.executionStatus === "not_performed" && <span className={styles.pill} data-status="none">Ejercicio no realizado</span>}
        <h3>Resultados por serie</h3>
        <ol className={styles.sets}>
          {exercise.sets.map(set => <li key={set.id}>
            <strong>Serie {set.number}</strong>
            <p>{set.prescribedReps} repeticiones pautadas{set.rir !== null ? ` — RIR ${set.rir}` : ""}</p>
            <p>{set.performed ? "Realizada" : "No realizada"} · {formatLoad(set.load, set.unit, displayUnit)}</p>
          </li>)}
        </ol>
      </article>)}
    </section>
  );
}
