export default function LoadingState({ message = "Cargando contenido…" }: { message?: string }) {
  return <div className="app-loading" role="status" aria-live="polite"><span>{message}</span></div>;
}
