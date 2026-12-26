
"use client";

import type { FormEvent } from "react";
import { logout } from "@/app/dashboard/actions";

const LOCAL_DRAFT_PREFIX = "tma-draft:";

export default function LogoutButton() {
  function prepareLogout(event: FormEvent<HTMLFormElement>) {
    try {
      // Identificar únicamente los respaldos temporales
      // de entrenamiento de nuestra aplicación.
      const draftKeys: string[] = [];

      for (
        let index = 0;
        index < window.localStorage.length;
        index++
      ) {
        const key = window.localStorage.key(index);

        if (key?.startsWith(LOCAL_DRAFT_PREFIX)) {
          draftKeys.push(key);
        }
      }

      // Advertir antes de eliminar cambios locales.
      if (draftKeys.length > 0) {
        const confirmed = window.confirm(
          "Hay cambios de entrenamiento guardados " +
          "temporalmente en este navegador. " +
          "Al cerrar sesión se eliminarán esas copias, " +
          "incluso si todavía no se sincronizaron. " +
          "¿Querés cerrar sesión igualmente?"
        );

        if (!confirmed) {
          event.preventDefault();
          return;
        }
      }

      // Eliminar solo las copias locales de entrenamiento.
      for (const key of draftKeys) {
        window.localStorage.removeItem(key);
      }
    } catch {
      event.preventDefault();

      window.alert(
        "No pudimos limpiar los respaldos locales. " +
        "Revisá los permisos de almacenamiento " +
        "del navegador antes de salir."
      );
    }
  }

  return (
    <form action={logout} onSubmit={prepareLogout}>
      <button type="submit">
        Cerrar sesión
      </button>
    </form>
  );
}