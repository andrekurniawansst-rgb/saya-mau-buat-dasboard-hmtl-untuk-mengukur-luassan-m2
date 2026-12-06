import { Loader2, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { fmt, plantAreaPx, type Plant } from "@/lib/geometry";
import { cn } from "@/lib/utils";

type Props = {
  hasImage: boolean;
  confidence: number;
  setConfidence: (n: number) => void;
  detecting: boolean;
  disabled: boolean;
  error: string | null;
  onDetect: () => void;
  onClear: () => void;
  plants: Plant[];
  counted: Plant[];
  hasRegions: boolean;
  onlyInside: boolean;
  setOnlyInside: (v: boolean) => void;
  showBoxes: boolean;
  setShowBoxes: (v: boolean) => void;
  measuredArea: number | null;
  areaInput: string;
  setAreaInput: (v: string) => void;
  area: number | null;
  metersPerPx: number | null;
};

export default function PlantPanel(p: Props) {
  const n = p.counted.length;
  const A = p.area;
  const dens = A && n ? n / A : null;
  const spacing = A && n ? Math.sqrt(A / n) : null;
  const canopyPx = p.counted.reduce((s, x) => s + plantAreaPx(x), 0);
  const m = p.metersPerPx;
  const canopy = m && n ? (canopyPx * m * m) / n : null;
  const cover = m && A && n ? Math.min(100, ((canopyPx * m * m) / A) * 100) : null;
  const confAvg = n ? p.counted.reduce((s, x) => s + x.confidence, 0) / n : null;
  const byClass = new Map<string, number>();
  p.counted.forEach((x) => byClass.set(x.label, (byClass.get(x.label) ?? 0) + 1));

  return (
    <div className="space-y-5">
      <section aria-labelledby="pl-h" className="space-y-3">
        <h3 id="pl-h" className="flex items-center gap-2 text-sm font-semibold">
          <Sprout className="size-4 text-primary" aria-hidden="true" /> Hitung tanaman dengan YOLOv11
        </h3>
        <p className="text-sm text-muted-foreground">
          Memakai model YOLOv11 yang dilatih di Roboflow (deteksi atau segmentasi), misalnya pohon sawit, kelapa, jagung, atau bibit.
        </p>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="pconf">Ambang keyakinan</Label>
            <span className="num text-sm">{p.confidence}%</span>
          </div>
          <input
            id="pconf"
            type="range"
            min={10}
            max={90}
            step={5}
            value={p.confidence}
            onChange={(e) => p.setConfidence(Number(e.target.value))}
            className="h-11 w-full accent-[var(--primary)]"
          />
        </div>
        <Button type="button" className="h-11 w-full" disabled={!p.hasImage || p.disabled} onClick={p.onDetect}>
          {p.detecting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sprout aria-hidden="true" />}
          {p.detecting ? "Menghitung tanaman…" : "Hitung tanaman"}
        </Button>
        {p.error && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {p.error}
          </p>
        )}
        <label className={cn("flex min-h-11 items-center gap-3 text-sm", !p.hasRegions && "cursor-not-allowed opacity-55")}>
          <input
            type="checkbox"
            className="size-5 accent-[var(--primary)]"
            checked={p.onlyInside}
            disabled={!p.hasRegions}
            onChange={(e) => p.setOnlyInside(e.target.checked)}
          />
          Hanya hitung di dalam batas lahan
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={p.showBoxes} onChange={(e) => p.setShowBoxes(e.target.checked)} />
          Tampilkan kotak tanaman di foto
        </label>
        {p.plants.length > 0 && (
          <button type="button" onClick={p.onClear} className="min-h-11 text-left text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Hapus hasil tanaman
          </button>
        )}
      </section>

      <Separator />

      <section aria-labelledby="pl-area" className="space-y-1.5">
        <h3 id="pl-area" className="mb-2 text-sm font-semibold">Luas untuk kerapatan</h3>
        <Label htmlFor="plarea">Luas (m²)</Label>
        <Input
          id="plarea"
          inputMode="decimal"
          placeholder={p.measuredArea ? fmt(p.measuredArea) : "mis. 10000"}
          value={p.areaInput}
          onChange={(e) => p.setAreaInput(e.target.value)}
          className="num h-11"
        />
        <p className="text-xs text-muted-foreground">
          {p.measuredArea ? `Kosongkan untuk memakai hasil ukur foto: ${fmt(p.measuredArea)} m².` : "Isi manual, atau ukur luas di tab Luas terlebih dahulu."}
        </p>
      </section>

      <Separator />

      <section aria-labelledby="pl-res" className="space-y-3">
        <h3 id="pl-res" className="text-sm font-semibold">
          Hasil hitung ({n}
          {n !== p.plants.length ? ` dari ${p.plants.length}` : ""})
        </h3>
        {p.plants.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada tanaman terdeteksi. Masukkan foto lalu klik "Hitung tanaman".</p>
        ) : (
          <>
            {byClass.size > 1 && (
              <ul className="space-y-1 rounded-md bg-muted p-3 text-sm">
                {[...byClass.entries()].map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-2">
                    <span>{k}</span>
                    <span className="num">{v}</span>
                  </li>
                ))}
              </ul>
            )}
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <Stat label="Jumlah tanaman" value={`${n.toLocaleString("id-ID")} pohon`} />
              <Stat label="Rata-rata keyakinan" value={confAvg !== null ? `${Math.round(confAvg * 100)}%` : "–"} />
              <Stat label="Kerapatan" value={dens ? `${fmt(dens, 4)} /m²` : "–"} />
              <Stat label="Populasi per hektar" value={dens ? `${fmt(dens * 10000, 0)} /ha` : "–"} />
              <Stat label="Jarak tanam rata-rata" value={spacing ? `± ${fmt(spacing)} m` : "–"} />
              <Stat label="Rata-rata luas tajuk" value={canopy !== null ? `${fmt(canopy)} m²` : "–"} />
              <Stat label="Tutupan tajuk" value={cover !== null ? `${fmt(cover, 1)}%` : "–"} />
              <Stat label="Luas dipakai" value={A ? `${fmt(A)} m²` : "–"} />
            </dl>
          </>
        )}
        <p className="text-xs text-muted-foreground">
          Jarak tanam ≈ √(luas ÷ jumlah) untuk pola bujur sangkar. Luas tajuk dari kotak/segmen deteksi dan butuh skala foto.
        </p>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="num font-medium">{value}</dd>
    </div>
  );
}
