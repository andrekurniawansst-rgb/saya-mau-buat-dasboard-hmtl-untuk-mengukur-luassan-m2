import { db } from "@/lib/db";
import type { Plant, Pt, Region } from "@/lib/geometry";

type RfPrediction = {
  x: number;
  y: number;
  width: number;
  height: number;
  class: string;
  confidence: number;
  points?: Pt[];
};

type RfResponse = {
  predictions?: RfPrediction[];
  image?: { width: number | string; height: number | string };
  error?: unknown;
  message?: unknown;
};

/** Nama API di mahirgpt.data.json: model batas lahan dan model tanaman YOLOv11. */
export type RfApi = "roboflow" | "yolo_tanaman";

type Detection = {
  label: string;
  confidence: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
  points: Pt[] | null;
};

/** Unggah foto ke folder "lahan" agar bisa dibaca Roboflow lewat URL. */
export async function uploadForRoboflow(file: File): Promise<string> {
  const f = await db.files.upload("lahan", file, undefined);
  return db.files.url(f.id) as string;
}

async function detectRaw(
  api: RfApi,
  imageUrl: string,
  natural: { w: number; h: number },
  confidence: number,
  overlap: number,
): Promise<Detection[]> {
  let data = (await db.call(api, {
    params: { image: imageUrl, confidence: String(confidence), overlap: String(overlap) },
  })) as RfResponse | string;

  if (typeof data === "string") {
    try {
      data = JSON.parse(data) as RfResponse;
    } catch {
      throw new Error("Jawaban Roboflow tidak dikenali.");
    }
  }
  if (!data || typeof data !== "object") throw new Error("Jawaban Roboflow kosong.");
  if (data.error && !data.predictions) {
    throw new Error(typeof data.error === "string" ? data.error : JSON.stringify(data.error));
  }

  const preds = Array.isArray(data.predictions) ? data.predictions : [];
  const rw = Number(data.image?.width) || natural.w;
  const rh = Number(data.image?.height) || natural.h;
  const kx = natural.w / rw;
  const ky = natural.h / rh;

  return preds
    .filter((p) => Number.isFinite(Number(p?.x)) && Number.isFinite(Number(p?.y)))
    .map((p) => ({
      label: String(p.class || "objek"),
      confidence: Number(p.confidence) || 0,
      cx: p.x * kx,
      cy: p.y * ky,
      w: (Number(p.width) || 0) * kx,
      h: (Number(p.height) || 0) * ky,
      points: Array.isArray(p.points) && p.points.length >= 3 ? p.points.map((q) => ({ x: q.x * kx, y: q.y * ky })) : null,
    }));
}

/** Model batas lahan (segmentasi atau deteksi) → poligon area. */
export async function runRoboflow(
  imageUrl: string,
  natural: { w: number; h: number },
  confidence: number,
  overlap: number,
): Promise<Region[]> {
  const found = await detectRaw("roboflow", imageUrl, natural, confidence, overlap);
  const stamp = Date.now();
  return found.map((d, i) => ({
    id: `rf-${stamp}-${i}`,
    label: d.label,
    points: d.points ?? [
      { x: d.cx - d.w / 2, y: d.cy - d.h / 2 },
      { x: d.cx + d.w / 2, y: d.cy - d.h / 2 },
      { x: d.cx + d.w / 2, y: d.cy + d.h / 2 },
      { x: d.cx - d.w / 2, y: d.cy + d.h / 2 },
    ],
    source: "roboflow" as const,
    confidence: d.confidence,
    visible: true,
  }));
}

/** Model tanaman YOLOv11 (dilatih/di-deploy di Roboflow) → daftar tanaman. */
export async function runPlants(
  imageUrl: string,
  natural: { w: number; h: number },
  confidence: number,
): Promise<Plant[]> {
  const found = await detectRaw("yolo_tanaman", imageUrl, natural, confidence, 30);
  return found.map((d, i) => ({ id: `pl-${i}`, ...d }));
}
