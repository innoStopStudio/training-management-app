import type { Metadata } from "next";
import { Suspense } from "react";
import localFont from "next/font/local";
import "./globals.css";
import ScrollNavigation from "./_components/ScrollNavigation";

const antonio = localFont({
  src: "./_fonts/antonio.woff2",
  weight: "100 700",
  variable: "--font-antonio",
  display: "swap",
});

const questrial = localFont({
  src: "./_fonts/questrial.woff2",
  variable: "--font-questrial",
  weight: "400",
  display: "swap",
});

// Conservar estas variables para las pantallas todavía no rediseñadas.
const geistSans = localFont({
  src: "./_fonts/geist.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: "./_fonts/geist-mono.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  ...(process.env.DEMO_MODE === "true" ? { robots: { index: false, follow: false } } : {}),
  title: "Training Management App",
  description: "Aplicación web para gestionar rutinas de entrenamiento, registrar cargas y consultar el historial de las alumnas.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${antonio.variable} ${questrial.variable} ${geistSans.variable} ${geistMono.variable}`}
    >
      <body>{children}<Suspense fallback={null}><ScrollNavigation /></Suspense></body>
    </html>
  );
}
