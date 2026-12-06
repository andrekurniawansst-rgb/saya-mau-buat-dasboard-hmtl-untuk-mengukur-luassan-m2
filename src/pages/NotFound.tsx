import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-4xl font-semibold">404</h1>
      <p className="text-muted-foreground">Halaman ini tidak ditemukan.</p>
      <Link to="/" className="text-primary underline underline-offset-4">Kembali ke dashboard</Link>
    </main>
  );
}
