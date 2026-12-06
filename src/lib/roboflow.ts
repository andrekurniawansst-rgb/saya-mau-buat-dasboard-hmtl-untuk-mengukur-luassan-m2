import { db } from "@/lib/db";
import type { Pt, Region } from "@/lib/geometry";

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
};

/** Unggah foto ke folder "lahan" agar bisa dibaca Roboflow lewat URL. */
export async function uploadForRoboflow(file: File): Promise<string> {
  const f = await db.files.upload("lahan", file, undefined);
  return db.files.url(f.id) as string;
}

/**
 * Jalankan model Roboflow (segmentasi atau deteksi) lewat proxy MahirGPT.
 * Koordinat dikonversi ke ukuran asli foto.
 */
export async function runRoboflow(
  imageUrl: string,
  natural: { w: number; h: number },
  confidence: number,
  overlap: number,
): Promise<Region[]> {
  const data = (await db.call("roboflow", {
    params: { image: imageUrl, confidence: String(confidence), overlap: String(overlap) },
  })) as RfResponse;

  const preds = data?.predictions ?? [];
  const rw = Number(data?.image?.width) || natural.w;
  const rh = Number(data?.image?.height) || natural.h;
  const kx = natural.w / rw;
  const ky = natural.h / rh;

  return preds.map((p, i) => {
    let pts: Pt[];
    if (p.points && p.points.length >= 3) {
      pts = p.points.map((q) => ({ x: q.x * kx, y: q.y * ky }));
    } else {
      const x0 = (p.x - p.width / 2) * kx;
      const y0 = (p.y - p.height / 2) * ky;
      const x1 = (p.x + p.width / 2) * kx;
      const y1 = (p.y + p.height / 2) * ky;
      pts = [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ];
    }
    return {
      id: `rf-${Date.now()}-${i}`,
      label: p.class || "objek",
      points: pts,
      source: "roboflow" as const,
      confidence: p.confidence,
      visible: true,
    };
  });
}
