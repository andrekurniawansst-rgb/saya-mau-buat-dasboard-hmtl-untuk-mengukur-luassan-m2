import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/geometry";

type Props = {
  area: number | null;
  areaPx: number;
  cut: number;
  fill: number;
  plants: number;
  plantsDetected: boolean;
  plantsPerHa: number | null;
  onExport: () => void;
};

export default function SummaryBar({ area, areaPx, cut, fill, plants, plantsDetected, plantsPerHa, onExport }: Props) {
  const net = cut - fill;
  return (
    <section aria-label="Ringkasan pengukuran" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-[repeat(5,1fr)_auto]">
      <Cell label="Luas terukur" value={area !== null ? `${fmt(area)} m²` : `${fmt(areaPx, 0)} px²`} sub={area !== null ? `${fmt(area / 10000, 4)} ha` : "atur skala untuk m²"} />
      <Cell label="Galian" value={`${fmt(cut)} m³`} tone="cut" />
      <Cell label="Timbunan" value={`${fmt(fill)} m³`} tone="fill" />
      <Cell
        label="Selisih tanah"
        value={`${fmt(Math.abs(net))} m³`}
        sub={Math.abs(net) < 0.01 ? "seimbang" : net > 0 ? "sisa, perlu dibuang" : "kurang, perlu tanah urug"}
      />
      <Cell
        label="Tanaman"
        value={`${plants.toLocaleString("id-ID")} pohon`}
        sub={!plantsDetected ? "belum dihitung" : plantsPerHa ? `${fmt(plantsPerHa, 0)} per ha` : "isi luas untuk kerapatan"}
        tone="plant"
        className="col-span-2 lg:col-span-1"
      />
      <div className="col-span-2 flex items-center bg-card p-3 lg:col-span-1">
        <Button type="button" variant="outline" className="h-11 w-full" onClick={onExport}>
          <Download aria-hidden="true" /> Unduh CSV
        </Button>
      </div>
    </section>
  );
}

const TONE = {
  cut: { dot: "bg-cut", text: "text-cut" },
  fill: { dot: "bg-fill", text: "text-fill" },
  plant: { dot: "bg-plant", text: "text-plant" },
} as const;

function Cell({ label, value, sub, tone, className }: { label: string; value: string; sub?: string; tone?: keyof typeof TONE; className?: string }) {
  return (
    <div className={`min-w-0 bg-card px-4 py-3 ${className ?? ""}`}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {tone && <span className={`size-2 rounded-full ${TONE[tone].dot}`} aria-hidden="true" />}
        {label}
      </p>
      <p className={`num mt-0.5 break-words text-lg font-semibold sm:text-xl ${tone ? TONE[tone].text : ""}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
