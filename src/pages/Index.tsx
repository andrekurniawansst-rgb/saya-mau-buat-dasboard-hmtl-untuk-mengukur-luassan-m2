import { useEffect } from "react";

/** Website ini sekarang memakai satu file HTML mandiri: /ukur-lahan.html */
const HTML_URL = "/ukur-lahan.html";

export default function Index() {
  useEffect(() => {
    window.location.replace(HTML_URL);
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">Ukur Lahan</h1>
      <p className="text-muted-foreground">Membuka dashboard…</p>
      <a href={HTML_URL} className="inline-flex h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
        Buka dashboard
      </a>
      <p className="text-sm font-medium">Prepared by: Andre Kurniawan, S.S.T., S.T.</p>
    </main>
  );
}
