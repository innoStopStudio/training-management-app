import "server-only";

// URL fija, no derivada de cabeceras Host enviadas por el navegador.
export function getAppUrl(): string {
  const raw = process.env.APP_URL;
  if (!raw) throw new Error("Falta APP_URL en .env.local");
  const parsed = new URL(raw);
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) {
    throw new Error("APP_URL debe ser HTTPS, salvo localhost");
  }
  if (parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("APP_URL debe ser el origen de la app, sin ruta ni credenciales");
  }
  return parsed.origin;
}
