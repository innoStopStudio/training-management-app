import Link from "next/link";
import styles from "../../coach-workspace.module.css";

type ExerciseValues = {
  name: string;
  instructions: string;
  demo_url: string | null;
  is_active: boolean;
};

type ExerciseFormProps = {
  action: (formData: FormData) => Promise<void>;
  initial?: ExerciseValues;
  submitLabel: string;
  cancelHref?: string;
};

export default function ExerciseForm({
  action,
  initial,
  submitLabel,
  cancelHref = "/dashboard/ejercicios",
}: ExerciseFormProps) {
  return (
    <form action={action}>
      <p>
        <label htmlFor="name">Nombre del ejercicio</label>
        <input
          id="name"
          name="name"
          type="text"
          maxLength={120}
          defaultValue={initial?.name ?? ""}
          required
        />
      </p>

      <p>
        <label htmlFor="instructions">
          Indicaciones para realizarlo
        </label>
        <textarea
          id="instructions"
          name="instructions"
          rows={5}
          maxLength={5000}
          defaultValue={initial?.instructions ?? ""}
          required
        />
      </p>

      <p>
        <label htmlFor="demo_url">
          Enlace demostrativo (opcional)
        </label>
        <input
          id="demo_url"
          name="demo_url"
          type="url"
          placeholder="https://..."
          defaultValue={initial?.demo_url ?? ""}
        />
      </p>

      <p>
        <label>
          <input
            name="is_active"
            type="checkbox"
            defaultChecked={initial?.is_active ?? true}
          />
          Ejercicio activo
        </label>
      </p>

      <div className={styles.actions}>
        <button type="submit">{submitLabel}</button>
        <Link className={styles.button} href={cancelHref}>Cancelar</Link>
      </div>
    </form>
  );
}