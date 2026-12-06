import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/geometry";

type Props = {
  area: number | null;
  areaPx: number;
  cut: number;
  fill: number;
  onExport: () => void;
};

export default function SummaryBar({ area, areaPx, cut, fill, onExport }: Props) {
  const net = cut - fill;
  return (
    <section aria-label="Ringkasan pengukuran" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-[repeat(4,1fr)_auto]">
      <Cell label="Luas terukur" value={area !== null ? `${fmt(area)} m²` : `${fmt(areaPx, 0)} px²`} sub={area !== null ? `${fmt(area / 10000, 4)} ha` : "atur skala untuk m²"} />
      <Cell label="Galian" value={`${fmt(cut)} m³`} tone="cut" />
      <Cell label="Timbunan" value={`${fmt(fill)} m³`} tone="fill" />
      <Cell
        label="Selisih tanah"
        value={`${fmt(Math.abs(net))} m³`}
        sub={Math.abs(net) < 0.01 ? "seimbang" : net > 0 ? "sisa, perlu dibuang" : "kurang, perlu tanah urug"}
      />
      <div className="col-span-2 flex items-center bg-card p-3 lg:col-span-1">
        <Button type="button" variant="outline" className="h-11 w-full" onClick={onExport}>
          <Download aria-hidden="true" /> Unduh CSV
        </Button>
      </div>
    </section>
  );
}

function Cell({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "cut" | "fill" }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {tone && <span className={tone === "cut" ? "size-2 rounded-full bg-cut" : "size-2 rounded-full bg-fill"} aria-hidden="true" />}
        {label}
      </p>
      <p className={`num mt-0.5 text-lg font-semibold sm:text-xl ${tone === "cut" ? "text-cut" : tone === "fill" ? "text-fill" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
