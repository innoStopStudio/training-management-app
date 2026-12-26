"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./alumnas.module.css";

export type AlumnaListItem = {
  id: string;
  name: string;
  city: string | null;
};

function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-AR");
}

export default function AlumnasDirectory({ alumnas }: { alumnas: AlumnaListItem[] }) {
  const [query, setQuery] = useState("");
  const terms = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);
  const results = alumnas.filter(({ name }) => {
    const normalizedName = normalizeSearch(name);
    return terms.every((term) => normalizedName.includes(term));
  });

  if (alumnas.length === 0) {
    return <p className={styles.notice}>Todavía no hay alumnas registradas.</p>;
  }

  return (
    <div className={styles.directory}>
      <label className={styles.search} htmlFor="coach-alumnas-query">
        <span className={styles.srOnly}>Buscar por nombre o apellido</span>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="5.5" />
          <path d="m15 15 4 4" />
        </svg>
        <input
          id="coach-alumnas-query"
          type="search"
          placeholder="Buscar por nombre o apellido"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          autoComplete="off"
        />
      </label>

      <p role="status" className={results.length === 0 ? styles.notice : styles.srOnly}>
        {results.length === 0
          ? "No encontramos alumnas con esa búsqueda."
          : `${results.length} ${results.length === 1 ? "ficha encontrada" : "fichas encontradas"}.`}
      </p>

      {results.length > 0 && (
        <div>
          <div className={styles.listHeader} aria-hidden="true">
            <span>Alumna</span>
            <span>Ciudad</span>
            <span>Acción</span>
          </div>
          <ul className={styles.list}>
            {results.map(({ id, name, city }) => (
              <li key={id}>
                <Link className={styles.row} href={`/dashboard/alumnas/${encodeURIComponent(id)}`}>
                  <span className={styles.rowIdentity}>
                    <span className={styles.initial} aria-hidden="true">
                      {Array.from(name)[0]?.toLocaleUpperCase("es-AR") ?? "A"}
                    </span>
                    <span className={styles.rowName}>{name}</span>
                  </span>
                  <span className={styles.city}>{city || "—"}</span>
                  <span className={styles.rowAction}>
                    <span className={styles.rowActionLabel}>Ver ficha</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
