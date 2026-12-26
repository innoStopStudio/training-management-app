"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createTemplate } from "../actions";
import styles from "../../coach-workspace.module.css";

type LibraryExercise = {
  id: string;
  name: string;
};

type DraftSet = {
  reps: string;
  rir: string;
};

type DraftExercise = {
  exerciseId: string;
  tempo: string;
  sets: DraftSet[];
};

type DraftDay = {
  label: string;
  exercises: DraftExercise[];
};

type Props = {
  library: LibraryExercise[];
  initialName?: string;
  initialDays?: DraftDay[];
  formHandler?: typeof createTemplate;
  submitLabel?: string;
  cancelHref?: string;
};

export default function TemplateComposer({
  library,
  initialName = "",
  initialDays,
  formHandler = createTemplate,
  submitLabel = "Guardar plantilla",
  cancelHref = "/dashboard/plantillas",
}: Props) {
  const [days, setDays] = useState<DraftDay[]>(initialDays ?? [
    { label: "Día 1", exercises: [] },
  ]);

  const [state, formAction, pending] = useActionState(
    formHandler,
    { message: "" }
  );

  // Trabajamos sobre una copia para actualizar el estado de React.
  function editDays(change: (copy: DraftDay[]) => void) {
    setDays((current) => {
      const copy = structuredClone(current);
      change(copy);
      return copy;
    });
  }

  function addDay() {
    setDays((current) => [
      ...current,
      {
        label: `Día ${current.length + 1}`,
        exercises: [],
      },
    ]);
  }

  function addExercise(dayIndex: number) {
    editDays((copy) => {
      copy[dayIndex].exercises.push({
        exerciseId: library[0]?.id ?? "",
        tempo: "",
        sets: [{ reps: "", rir: "" }],
      });
    });
  }

  function moveExercise(
    dayIndex: number,
    exerciseIndex: number,
    direction: number
  ) {
    editDays((copy) => {
      const items = copy[dayIndex].exercises;
      const target = exerciseIndex + direction;

      if (target < 0 || target >= items.length) return;

      [items[exerciseIndex], items[target]] = [
        items[target],
        items[exerciseIndex],
      ];
    });
  }

  return (
    <form action={formAction}>
      <p className={styles.panel}>
        <label htmlFor="template-name">
          Nombre de la plantilla
        </label>
        <input
          id="template-name"
          name="name"
          type="text"
          maxLength={120}
          placeholder="Ej.: Fuerza general"
          defaultValue={initialName}
          required
        />
      </p>

      <input
        type="hidden"
        name="days_json"
        value={JSON.stringify(days)}
        readOnly
      />

      {days.map((day, dayIndex) => (
        <fieldset
          key={dayIndex}
          className={styles.day}
        >
          <legend>
            Día {dayIndex + 1}
          </legend>

          <p>
            <label htmlFor={`day-${dayIndex}`}>
              Nombre del día
            </label>
            <input
              id={`day-${dayIndex}`}
              value={day.label}
              maxLength={80}
              required
              onChange={(event) =>
                editDays((copy) => {
                  copy[dayIndex].label = event.target.value;
                })
              }
            />
          </p>

          {day.exercises.map((item, exerciseIndex) => (
            <section
              key={exerciseIndex}
              className={styles.card}
            >
              <h3>Ejercicio {exerciseIndex + 1}</h3>

              <p>
                <label
                  htmlFor={`exercise-${dayIndex}-${exerciseIndex}`}
                >
                  Ejercicio de la biblioteca
                </label>
                <select
                  id={`exercise-${dayIndex}-${exerciseIndex}`}
                  value={item.exerciseId}
                  required
                  onChange={(event) =>
                    editDays((copy) => {
                      copy[dayIndex].exercises[
                        exerciseIndex
                      ].exerciseId = event.target.value;
                    })
                  }
                >
                  {library.map((exercise) => (
                    <option
                      key={exercise.id}
                      value={exercise.id}
                    >
                      {exercise.name}
                    </option>
                  ))}
                </select>
              </p>

              <p>
                <label
                  htmlFor={`tempo-${dayIndex}-${exerciseIndex}`}
                >
                  Tempo
                </label>
                <input
                  id={`tempo-${dayIndex}-${exerciseIndex}`}
                  value={item.tempo}
                  maxLength={80}
                  placeholder="Ej.: 3-1-1"
                  required
                  onChange={(event) =>
                    editDays((copy) => {
                      copy[dayIndex].exercises[
                        exerciseIndex
                      ].tempo = event.target.value;
                    })
                  }
                />
              </p>

              <h4>Series pautadas</h4>

              {item.sets.map((set, setIndex) => (
                <div
                  key={setIndex}
                  className={styles.series}
                >
                  <strong>Serie {setIndex + 1}</strong>

                  <p>
                    <label
                      htmlFor={`reps-${dayIndex}-${exerciseIndex}-${setIndex}`}
                    >
                      Repeticiones
                    </label>
                    <input
                      id={`reps-${dayIndex}-${exerciseIndex}-${setIndex}`}
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      required
                      value={set.reps}
                      onChange={(event) =>
                        editDays((copy) => {
                          copy[dayIndex].exercises[
                            exerciseIndex
                          ].sets[setIndex].reps = event.target.value;
                        })
                      }
                    />
                  </p>

                  <p>
                    <label
                      htmlFor={`rir-${dayIndex}-${exerciseIndex}-${setIndex}`}
                    >
                      RIR (opcional)
                    </label>
                    <input
                      id={`rir-${dayIndex}-${exerciseIndex}-${setIndex}`}
                      type="number"
                      min="0"
                      max="99.9"
                      step="0.1"
                      value={set.rir}
                      onChange={(event) =>
                        editDays((copy) => {
                          copy[dayIndex].exercises[
                            exerciseIndex
                          ].sets[setIndex].rir = event.target.value;
                        })
                      }
                    />
                  </p>

                  <button
                    type="button"
                    disabled={item.sets.length === 1}
                    onClick={() =>
                      editDays((copy) => {
                        copy[dayIndex].exercises[
                          exerciseIndex
                        ].sets.splice(setIndex, 1);
                      })
                    }
                  >
                    Quitar serie
                  </button>
                </div>
              ))}

              <p>
                <button
                  type="button"
                  disabled={item.sets.length >= 12}
                  onClick={() =>
                    editDays((copy) => {
                      copy[dayIndex].exercises[
                        exerciseIndex
                      ].sets.push({ reps: "", rir: "" });
                    })
                  }
                >
                  + Agregar serie
                </button>
              </p>

              <div className={styles.actions}>
                <button
                  type="button"
                  disabled={exerciseIndex === 0}
                  onClick={() =>
                    moveExercise(
                      dayIndex,
                      exerciseIndex,
                      -1
                    )
                  }
                >
                  Subir
                </button>{" "}
                <button
                  type="button"
                  disabled={
                    exerciseIndex === day.exercises.length - 1
                  }
                  onClick={() =>
                    moveExercise(
                      dayIndex,
                      exerciseIndex,
                      1
                    )
                  }
                >
                  Bajar
                </button>{" "}
                <button
                  type="button"
                  onClick={() =>
                    editDays((copy) => {
                      copy[dayIndex].exercises.splice(
                        exerciseIndex,
                        1
                      );
                    })
                  }
                >
                  Quitar ejercicio
                </button>
              </div>
            </section>
          ))}

          <p>
            <button
              type="button"
              disabled={
                library.length === 0 ||
                day.exercises.length >= 12
              }
              onClick={() => addExercise(dayIndex)}
            >
              + Agregar ejercicio
            </button>
          </p>

          <button
            type="button"
            disabled={days.length === 1}
            onClick={() =>
              editDays((copy) => {
                copy.splice(dayIndex, 1);
              })
            }
          >
            Quitar día
          </button>
        </fieldset>
      ))}

      <p>
        <button
          type="button"
          disabled={days.length >= 7}
          onClick={addDay}
        >
          + Agregar día
        </button>
      </p>

      {state.message && (
        <p role="alert">{state.message}</p>
      )}

      <div className={styles.actions}>
        <button type="submit" disabled={pending}>
          {pending ? "Guardando…" : submitLabel}
        </button>
        <Link className={styles.button} href={cancelHref}>Cancelar</Link>
      </div>
    </form>
  );
}
