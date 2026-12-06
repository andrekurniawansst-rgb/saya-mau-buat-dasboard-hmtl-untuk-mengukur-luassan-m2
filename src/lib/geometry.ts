export type Pt = { x: number; y: number };

export type Region = {
  id: string;
  label: string;
  points: Pt[];
  source: "roboflow" | "manual";
  confidence?: number;
  visible: boolean;
};

/** Satu tanaman hasil deteksi YOLOv11 (koordinat foto asli). */
export type Plant = {
  id: string;
  label: string;
  confidence: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
  points: Pt[] | null;
};

export function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

export function plantAreaPx(p: Plant): number {
  return p.points ? polygonAreaPx(p.points) : p.w * p.h;
}

/** Luas poligon dalam piksel² (rumus shoelace). */
export function polygonAreaPx(pts: Pt[]): number {
  if (pts.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export function perimeterPx(pts: Pt[]): number {
  if (pts.length < 2) return 0;
  let s = 0;
  for (let i = 0; i < pts.length; i++) s += dist(pts[i], pts[(i + 1) % pts.length]);
  return s;
}

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function centroid(pts: Pt[]): Pt {
  const n = pts.length || 1;
  return {
    x: pts.reduce((s, p) => s + p.x, 0) / n,
    y: pts.reduce((s, p) => s + p.y, 0) / n,
  };
}

export function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "–";
  return n.toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const PALETTE = ["#2F6B4F", "#2E6FA8", "#B8611F", "#7A4FA0", "#A3324F", "#5C7A1F", "#1F7A7A"];
export function colorFor(label: string): string {
  let h = 0;
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export type LevelResult = {
  cut: number;
  fill: number;
  mean: number;
  min: number;
  max: number;
  cellArea: number;
  count: number;
};

/** Hitung galian/timbunan dengan metode grid (luas per sel × beda tinggi). */
export function levelCalc(grid: (number | null)[][], target: number, totalArea: number): LevelResult {
  const vals = grid.flat().filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const cells = grid.length * (grid[0]?.length ?? 0);
  const cellArea = cells > 0 ? totalArea / cells : 0;
  let cut = 0;
  let fill = 0;
  for (const v of vals) {
    const d = v - target;
    if (d > 0) cut += d * cellArea;
    else fill += -d * cellArea;
  }
  const mean = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
  return {
    cut,
    fill,
    mean,
    min: vals.length ? Math.min(...vals) : 0,
    max: vals.length ? Math.max(...vals) : 0,
    cellArea,
    count: vals.length,
  };
}
