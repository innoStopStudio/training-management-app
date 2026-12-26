"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

function getParent(path: string): string | null {
  const parts = path.split("/").filter(Boolean);
  if (parts.length <= 1) return null;
  if (parts[0] === "alumna") {
    if (parts[1] === "entrenamiento") return "/alumna/entrenar";
    if (parts[1] === "historial" && parts[2]) return "/alumna/historial";
    return "/alumna";
  }
  if (parts[0] === "colaboradora") {
    return parts[1] === "alumnas" && parts[2] ? "/colaboradora/alumnas" : "/colaboradora";
  }
  if (parts[0] === "dashboard") {
    if (parts.length >= 5 && parts[1] === "alumnas" && parts[3] === "historial") return `/dashboard/alumnas/${parts[2]}/historial`;
    if (parts.length >= 4 && parts[1] === "alumnas" && parts[3] === "historial") return `/dashboard/alumnas/${parts[2]}`;
    if (parts.length >= 4 && parts[1] === "alumnas") return `/dashboard/alumnas/${parts[2]}`;
    if (parts.length >= 3) return `/dashboard/${parts[1]}`;
    return "/dashboard";
  }
  return null;
}

export default function ScrollNavigation() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => setVisible(window.scrollY > 520);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [pathname]);
  // The workout editor has its own back/review links and bottom navigation.
  // Floating shortcuts can overlap form controls, especially on narrow screens.
  const isWorkoutDetail = /^\/alumna\/entrenamiento\/[^/]+\/?$/.test(pathname);
  if (!visible || isWorkoutDetail) return null;
  const backHref = getParent(pathname);
  return (
    <nav className="app-scroll-nav" aria-label="Atajos para navegar">
      {backHref && <Link href={backHref} title="Volver a la sección anterior">← Volver</Link>}
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })} title="Ir al principio de la página">↑ Subir</button>
    </nav>
  );
}
