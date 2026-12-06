import { Mountain } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { fmt, type LevelResult } from "@/lib/geometry";
import { cn } from "@/lib/utils";

type Props = {
  grid: string[][];
  setGrid: (g: string[][]) => void;
  targetMode: "mean" | "custom";
  setTargetMode: (m: "mean" | "custom") => void;
  targetCustom: string;
  setTargetCustom: (v: string) => void;
  target: number;
  measuredArea: number | null;
  areaInput: string;
  setAreaInput: (v: string) => void;
  usedArea: number;
  result: LevelResult;
};

function resize(grid: string[][], rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => grid[r]?.[c] ?? ""));
}

export default function LevelingPanel(p: Props) {
  const rows = p.grid.length;
  const cols = p.grid[0]?.length ?? 0;
  const diffs = p.grid.flat().map((v) => parseFloat(v.replace(",", ".")) - p.target).filter((d) => Number.isFinite(d));
  const maxAbs = Math.max(0.001, ...diffs.map(Math.abs));

  return (
    <div className="space-y-5">
      <section aria-labelledby="lv-area" className="space-y-3">
        <h3 id="lv-area" className="flex items-center gap-2 text-sm font-semibold">
          <Mountain className="size-4 text-primary" aria-hidden="true" /> Luas yang diratakan
        </h3>
        <div className="space-y-1.5">
          <Label htmlFor="lvarea">Luas (m²)</Label>
          <Input
            id="lvarea"
            inputMode="decimal"
            placeholder={p.measuredArea ? fmt(p.measuredArea) : "mis. 1200"}
            value={p.areaInput}
            onChange={(e) => p.setAreaInput(e.target.value)}
            className="num h-11"
          />
          <p className="text-xs text-muted-foreground">
            {p.measuredArea
              ? `Kosongkan untuk memakai hasil ukur foto: ${fmt(p.measuredArea)} m².`
              : "Isi manual, atau ukur luas di tab Luas terlebih dahulu."}
          </p>
        </div>
      </section>

      <Separator />

      <section aria-labelledby="lv-grid" className="space-y-3">
        <h3 id="lv-grid" className="text-sm font-semibold">Elevasi titik ukur (m)</h3>
        <p className="text-xs text-muted-foreground">
          Masukkan hasil waterpass/total station per titik grid, dari utara-barat ke selatan-timur. Luas dibagi rata ke setiap sel.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="rows">Baris</Label>
            <Input
              id="rows"
              type="number"
              min={1}
              max={12}
              value={rows}
              onChange={(e) => p.setGrid(resize(p.grid, Math.min(12, Math.max(1, Number(e.target.value) || 1)), cols))}
              className="num h-11"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cols">Kolom</Label>
            <Input
              id="cols"
              type="number"
              min={1}
              max={12}
              value={cols}
              onChange={(e) => p.setGrid(resize(p.grid, rows, Math.min(12, Math.max(1, Number(e.target.value) || 1))))}
              className="num h-11"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-1">
            <caption className="sr-only">Grid elevasi dan beda tinggi terhadap elevasi rencana</caption>
            <tbody>
              {p.grid.map((row, r) => (
                <tr key={r}>
                  {row.map((v, c) => {
                    const z = parseFloat(v.replace(",", "."));
                    const d = Number.isFinite(z) ? z - p.target : NaN;
                    const t = Number.isFinite(d) ? Math.min(1, Math.abs(d) / maxAbs) : 0;
                    const bg = !Number.isFinite(d)
                      ? "transparent"
                      : d > 0
                        ? `color-mix(in srgb, var(--cut) ${Math.round(15 + t * 55)}%, transparent)`
                        : `color-mix(in srgb, var(--fill) ${Math.round(15 + t * 55)}%, transparent)`;
                    return (
                      <td key={c} className="p-0">
                        <label className="sr-only" htmlFor={`z-${r}-${c}`}>
                          Elevasi baris {r + 1} kolom {c + 1}
                        </label>
                        <input
                          id={`z-${r}-${c}`}
                          inputMode="decimal"
                          value={v}
                          onChange={(e) => {
                            const g = p.grid.map((rr) => [...rr]);
                            g[r][c] = e.target.value;
                            p.setGrid(g);
                          }}
                          title={Number.isFinite(d) ? `${d > 0 ? "Galian" : "Timbunan"} ${fmt(Math.abs(d), 3)} m` : undefined}
                          className="num h-11 w-[4.5rem] rounded-md border border-input px-1.5 text-center text-sm"
                          style={{ background: bg }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm bg-cut/60" aria-hidden="true" /> Lebih tinggi → galian
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm bg-fill/60" aria-hidden="true" /> Lebih rendah → timbunan
          </span>
        </div>
      </section>

      <Separator />

      <section aria-labelledby="lv-target" className="space-y-3">
        <h3 id="lv-target" className="text-sm font-semibold">Elevasi rencana</h3>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1" role="group" aria-label="Pilihan elevasi rencana">
          {(
            [
              ["mean", "Seimbang (rata-rata)"],
              ["custom", "Tentukan sendiri"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              aria-pressed={p.targetMode === v}
              onClick={() => p.setTargetMode(v)}
              className={cn(
                "h-10 rounded text-sm font-medium transition-colors",
                p.targetMode === v ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {l}
            </button>
          ))}
        </div>
        {p.targetMode === "custom" ? (
          <div className="space-y-1.5">
            <Label htmlFor="target">Elevasi rencana (m)</Label>
            <Input id="target" inputMode="decimal" value={p.targetCustom} onChange={(e) => p.setTargetCustom(e.target.value)} className="num h-11" />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Elevasi <span className="num font-semibold text-foreground">{fmt(p.target, 3)} m</span> — volume galian ≈ timbunan, tanah tidak perlu
            dibuang atau didatangkan.
          </p>
        )}

        <dl className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Titik terisi" value={`${p.result.count} / ${rows * cols}`} />
          <Stat label="Luas per sel" value={`${fmt(p.result.cellArea)} m²`} />
          <Stat label="Elevasi tertinggi" value={`${fmt(p.result.max, 3)} m`} />
          <Stat label="Elevasi terendah" value={`${fmt(p.result.min, 3)} m`} />
          <Stat label="Beda tinggi" value={`${fmt(p.result.max - p.result.min, 3)} m`} />
          <Stat label="Luas dipakai" value={`${fmt(p.usedArea)} m²`} />
        </dl>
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
