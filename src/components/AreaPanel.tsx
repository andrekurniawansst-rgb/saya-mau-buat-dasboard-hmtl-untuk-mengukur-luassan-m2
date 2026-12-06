import { Eye, EyeOff, Loader2, PenLine, Ruler, ScanSearch, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { colorFor, fmt, perimeterPx, polygonAreaPx, type Region } from "@/lib/geometry";
import type { CanvasMode } from "@/components/MeasureCanvas";
import { cn } from "@/lib/utils";

export type ScaleMethod = "gsd" | "line";

type Props = {
  hasImage: boolean;
  mode: CanvasMode;
  setMode: (m: CanvasMode) => void;
  scaleMethod: ScaleMethod;
  setScaleMethod: (m: ScaleMethod) => void;
  gsdCm: string;
  setGsdCm: (v: string) => void;
  refLen: string;
  setRefLen: (v: string) => void;
  refPxLength: number | null;
  clearRef: () => void;
  metersPerPx: number | null;
  confidence: number;
  setConfidence: (n: number) => void;
  detecting: boolean;
  detectError: string | null;
  onDetect: () => void;
  draftCount: number;
  onFinishDraft: () => void;
  onCancelDraft: () => void;
  manualLabel: string;
  setManualLabel: (v: string) => void;
  regions: Region[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onClearRoboflow: () => void;
};

export default function AreaPanel(p: Props) {
  const mpp = p.metersPerPx;
  const byClass = new Map<string, number>();
  for (const r of p.regions) {
    if (!r.visible) continue;
    byClass.set(r.label, (byClass.get(r.label) ?? 0) + polygonAreaPx(r.points));
  }

  return (
    <div className="space-y-5">
      {/* Skala */}
      <section aria-labelledby="skala-h" className="space-y-3">
        <h3 id="skala-h" className="flex items-center gap-2 text-sm font-semibold">
          <Ruler className="size-4 text-primary" aria-hidden="true" /> Skala foto
        </h3>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1" role="group" aria-label="Metode skala">
          {(
            [
              ["gsd", "GSD drone"],
              ["line", "Garis referensi"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              aria-pressed={p.scaleMethod === v}
              onClick={() => p.setScaleMethod(v)}
              className={cn(
                "h-10 rounded text-sm font-medium transition-colors",
                p.scaleMethod === v ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        {p.scaleMethod === "gsd" ? (
          <div className="space-y-1.5">
            <Label htmlFor="gsd">GSD (cm per piksel)</Label>
            <Input id="gsd" inputMode="decimal" value={p.gsdCm} onChange={(e) => p.setGsdCm(e.target.value)} className="num h-11" />
            <p className="text-xs text-muted-foreground">Lihat di laporan misi drone. Contoh: terbang 100 m dengan DJI Mini ≈ 2,7 cm/px.</p>
          </div>
        ) : (
          <div className="space-y-2">
            <Button
              type="button"
              variant={p.mode === "scale" ? "default" : "outline"}
              className="h-11 w-full"
              disabled={!p.hasImage}
              onClick={() => p.setMode(p.mode === "scale" ? "view" : "scale")}
            >
              <Ruler aria-hidden="true" />
              {p.refPxLength ? "Gambar ulang garis" : "Gambar garis di foto"}
            </Button>
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="reflen">Panjang sebenarnya (m)</Label>
                <Input id="reflen" inputMode="decimal" value={p.refLen} onChange={(e) => p.setRefLen(e.target.value)} className="num h-11" />
              </div>
              {p.refPxLength && (
                <Button type="button" variant="ghost" size="icon" className="size-11" onClick={p.clearRef} aria-label="Hapus garis referensi">
                  <X />
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {p.refPxLength ? `Garis: ${fmt(p.refPxLength, 0)} px` : "Pakai patok, pagar, atau meteran yang terlihat di foto."}
            </p>
          </div>
        )}
        <p className={cn("rounded-md px-3 py-2 text-sm", mpp ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
          {mpp ? (
            <>
              1 piksel = <span className="num font-semibold">{fmt(mpp * 100, 3)} cm</span>
            </>
          ) : (
            "Skala belum diatur — luas tampil dalam piksel."
          )}
        </p>
      </section>

      <Separator />

      {/* Roboflow */}
      <section aria-labelledby="rf-h" className="space-y-3">
        <h3 id="rf-h" className="flex items-center gap-2 text-sm font-semibold">
          <ScanSearch className="size-4 text-primary" aria-hidden="true" /> Deteksi otomatis Roboflow
        </h3>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="conf">Ambang keyakinan</Label>
            <span className="num text-sm">{p.confidence}%</span>
          </div>
          <input
            id="conf"
            type="range"
            min={10}
            max={90}
            step={5}
            value={p.confidence}
            onChange={(e) => p.setConfidence(Number(e.target.value))}
            className="h-11 w-full accent-[var(--primary)]"
          />
        </div>
        <Button type="button" className="h-11 w-full" disabled={!p.hasImage || p.detecting} onClick={p.onDetect}>
          {p.detecting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ScanSearch aria-hidden="true" />}
          {p.detecting ? "Mendeteksi…" : "Jalankan deteksi lahan"}
        </Button>
        {p.detectError && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {p.detectError}
          </p>
        )}
        {p.regions.some((r) => r.source === "roboflow") && (
          <button type="button" onClick={p.onClearRoboflow} className="min-h-11 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Hapus semua hasil Roboflow
          </button>
        )}
      </section>

      <Separator />

      {/* Manual */}
      <section aria-labelledby="man-h" className="space-y-3">
        <h3 id="man-h" className="flex items-center gap-2 text-sm font-semibold">
          <PenLine className="size-4 text-primary" aria-hidden="true" /> Gambar batas manual
        </h3>
        <div className="space-y-1.5">
          <Label htmlFor="mlabel">Nama area</Label>
          <Input id="mlabel" value={p.manualLabel} onChange={(e) => p.setManualLabel(e.target.value)} className="h-11" />
        </div>
        {p.mode === "draw" ? (
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" className="h-11" disabled={p.draftCount < 3} onClick={p.onFinishDraft}>
              Tutup poligon ({p.draftCount})
            </Button>
            <Button type="button" variant="outline" className="h-11" onClick={p.onCancelDraft}>
              Batal
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" className="h-11 w-full" disabled={!p.hasImage} onClick={() => p.setMode("draw")}>
            <PenLine aria-hidden="true" /> Mulai menggambar
          </Button>
        )}
      </section>

      <Separator />

      {/* Daftar */}
      <section aria-labelledby="list-h" className="space-y-3">
        <h3 id="list-h" className="text-sm font-semibold">Area terukur ({p.regions.length})</h3>
        {p.regions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada area. Jalankan deteksi atau gambar batas manual.</p>
        ) : (
          <>
            {byClass.size > 1 && (
              <ul className="space-y-1 rounded-md bg-muted p-3 text-sm">
                {[...byClass.entries()].map(([label, px]) => (
                  <li key={label} className="flex justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: colorFor(label) }} aria-hidden="true" />
                      {label}
                    </span>
                    <span className="num">{mpp ? `${fmt(px * mpp * mpp)} m²` : `${fmt(px, 0)} px²`}</span>
                  </li>
                ))}
              </ul>
            )}
            <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {p.regions.map((r) => {
                const a = polygonAreaPx(r.points);
                const per = perimeterPx(r.points);
                const sel = r.id === p.selectedId;
                return (
                  <li
                    key={r.id}
                    className={cn("flex items-center gap-2 rounded-md border bg-card px-2 py-1.5", sel && "border-primary ring-1 ring-primary")}
                  >
                    <button type="button" onClick={() => p.onSelect(sel ? null : r.id)} className="min-h-11 flex-1 text-left" aria-pressed={sel}>
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: colorFor(r.label) }} aria-hidden="true" />
                        {r.label}
                        {r.confidence !== undefined && <span className="num text-xs text-muted-foreground">{Math.round(r.confidence * 100)}%</span>}
                      </span>
                      <span className="num block text-xs text-muted-foreground">
                        {mpp ? `${fmt(a * mpp * mpp)} m² · keliling ${fmt(per * mpp, 1)} m` : `${fmt(a, 0)} px²`}
                      </span>
                    </button>
                    <Button type="button" variant="ghost" size="icon" className="size-11" onClick={() => p.onToggle(r.id)} aria-label={r.visible ? `Sembunyikan ${r.label}` : `Tampilkan ${r.label}`}>
                      {r.visible ? <Eye /> : <EyeOff />}
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="size-11 text-destructive" onClick={() => p.onRemove(r.id)} aria-label={`Hapus ${r.label}`}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
