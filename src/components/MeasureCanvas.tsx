import { useRef } from "react";
import { ImageUp } from "lucide-react";
import { centroid, colorFor, type Plant, type Pt, type Region } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import ImageSourceButtons from "@/components/ImageSourceButtons";

export type CanvasMode = "view" | "draw" | "scale";

type Props = {
  imageSrc: string | null;
  natural: { w: number; h: number } | null;
  onNatural: (n: { w: number; h: number }) => void;
  regions: Region[];
  draft: Pt[];
  refLine: Pt[];
  mode: CanvasMode;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onPoint: (p: Pt) => void;
  onFinishDraft: () => void;
  onFile: (f: File) => void;
  onUrl: (u: string) => void;
  plants?: Plant[];
  countedIds?: Set<string>;
};

const EMPTY_PLANTS: Plant[] = [];
const EMPTY_IDS = new Set<string>();

export default function MeasureCanvas(props: Props) {
  const { imageSrc, natural, regions, draft, refLine, mode, selectedId } = props;
  const plants = props.plants ?? EMPTY_PLANTS;
  const countedIds = props.countedIds ?? EMPTY_IDS;
  const svgRef = useRef<SVGSVGElement>(null);

  if (!imageSrc) return <EmptyDrop onFile={props.onFile} onUrl={props.onUrl} />;

  const unit = natural ? Math.max(natural.w, natural.h) / 400 : 2;

  function toImage(e: React.MouseEvent): Pt | null {
    const svg = svgRef.current;
    if (!svg || !natural) return null;
    const r = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * natural.w,
      y: ((e.clientY - r.top) / r.height) * natural.h,
    };
  }

  return (
    <div className="relative overflow-hidden rounded-lg border bg-[#1C2321]">
      <div className="relative mx-auto w-full">
        <img
          src={imageSrc}
          alt="Foto lahan yang sedang diukur"
          className="block h-auto w-full select-none"
          draggable={false}
          onLoad={(e) => {
            const el = e.currentTarget;
            props.onNatural({ w: el.naturalWidth, h: el.naturalHeight });
          }}
        />
        {natural && (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${natural.w} ${natural.h}`}
            preserveAspectRatio="none"
            className={cn("absolute inset-0 h-full w-full", mode !== "view" && "cursor-crosshair")}
            onClick={(e) => {
              if (mode === "view") {
                props.onSelect(null);
                return;
              }
              const p = toImage(e);
              if (p) props.onPoint(p);
            }}
            onDoubleClick={(e) => {
              if (mode === "draw") {
                e.preventDefault();
                props.onFinishDraft();
              }
            }}
            role="img"
            aria-label="Lapisan pengukuran di atas foto"
          >
            {regions
              .filter((r) => r.visible)
              .map((r) => {
                const c = colorFor(r.label);
                const sel = r.id === selectedId;
                const cen = centroid(r.points);
                return (
                  <g
                    key={r.id}
                    onClick={(e) => {
                      if (mode !== "view") return;
                      e.stopPropagation();
                      props.onSelect(r.id);
                    }}
                    className={mode === "view" ? "cursor-pointer" : undefined}
                  >
                    <polygon
                      points={r.points.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill={c}
                      fillOpacity={sel ? 0.45 : 0.25}
                      stroke={sel ? "#FFFFFF" : c}
                      strokeWidth={sel ? 3 : 2}
                      vectorEffect="non-scaling-stroke"
                    />
                    <text
                      x={cen.x}
                      y={cen.y}
                      fontSize={unit * 9}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#FFFFFF"
                      stroke="#1C2321"
                      strokeWidth={unit * 1.6}
                      paintOrder="stroke"
                      style={{ fontFamily: "IBM Plex Sans, sans-serif", fontWeight: 600, pointerEvents: "none" }}
                    >
                      {r.label}
                    </text>
                  </g>
                );
              })}

            {plants.length > 0 && (
              <g pointerEvents="none">
                {plants.map((p) => {
                  const ok = countedIds.has(p.id);
                  const c = ok ? "#B6F36B" : "#9AA39D";
                  const dash = ok ? undefined : "4 3";
                  return (
                    <g key={p.id}>
                      {p.points ? (
                        <polygon
                          points={p.points.map((q) => `${q.x},${q.y}`).join(" ")}
                          fill={c}
                          fillOpacity={0.18}
                          stroke={c}
                          strokeWidth={1.5}
                          strokeDasharray={dash}
                          vectorEffect="non-scaling-stroke"
                        />
                      ) : (
                        <rect
                          x={p.cx - p.w / 2}
                          y={p.cy - p.h / 2}
                          width={p.w}
                          height={p.h}
                          fill="none"
                          stroke={c}
                          strokeWidth={1.5}
                          strokeDasharray={dash}
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                      <circle cx={p.cx} cy={p.cy} r={unit * 1.6} fill={c} stroke="#1C2321" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                    </g>
                  );
                })}
              </g>
            )}

            {draft.length > 0 && (
              <g pointerEvents="none">
                <polyline
                  points={draft.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="#F3F4EF"
                  fillOpacity={0.15}
                  stroke="#FFD25A"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                />
                {draft.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={unit * 3} fill="#FFD25A" stroke="#1C2321" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            )}

            {refLine.length > 0 && (
              <g pointerEvents="none">
                {refLine.length === 2 && (
                  <line
                    x1={refLine[0].x}
                    y1={refLine[0].y}
                    x2={refLine[1].x}
                    y2={refLine[1].y}
                    stroke="#FF5A8A"
                    strokeWidth={3}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {refLine.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={unit * 3} fill="#FF5A8A" stroke="#FFFFFF" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            )}
          </svg>
        )}
      </div>
      {mode !== "view" && (
        <p className="absolute left-3 top-3 rounded-md bg-[#1C2321]/85 px-3 py-1.5 text-xs font-medium text-white">
          {mode === "draw"
            ? "Klik untuk menambah titik · klik ganda untuk menutup poligon"
            : "Klik dua titik pada benda yang panjangnya diketahui"}
        </p>
      )}
    </div>
  );
}

function EmptyDrop({ onFile, onUrl }: { onFile: (f: File) => void; onUrl: (u: string) => void }) {
  return (
    <div
      className="flex min-h-[340px] flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-input bg-card p-6 text-center transition-colors hover:border-primary md:min-h-[480px]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
    >
      <ImageUp className="size-10 text-primary" aria-hidden="true" />
      <span className="text-base font-semibold">Masukkan foto lahan dari atas</span>
      <span className="max-w-sm text-sm text-muted-foreground">
        Ambil langsung dengan kamera HP, pilih file, atau buka dari link web. Foto drone tegak lurus (ortofoto) memberi hasil luas paling akurat.
        JPG atau PNG, maksimal 10 MB.
      </span>
      <ImageSourceButtons onFile={onFile} onUrl={onUrl} className="mt-2" />
      <span className="text-xs text-muted-foreground">Bisa juga seret file foto ke kotak ini.</span>
    </div>
  );
}
