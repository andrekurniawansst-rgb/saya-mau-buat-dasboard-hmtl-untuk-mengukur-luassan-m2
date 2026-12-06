import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import ImageSourceButtons from "@/components/ImageSourceButtons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MeasureCanvas, { type CanvasMode } from "@/components/MeasureCanvas";
import AreaPanel, { type ScaleMethod } from "@/components/AreaPanel";
import LevelingPanel from "@/components/LevelingPanel";
import SummaryBar from "@/components/SummaryBar";
import PlantPanel from "@/components/PlantPanel";
import OpenOnPhone from "@/components/OpenOnPhone";
import { dist, levelCalc, plantAreaPx, pointInPolygon, polygonAreaPx, type Plant, type Pt, type Region } from "@/lib/geometry";
import { runPlants, runRoboflow, uploadForRoboflow } from "@/lib/roboflow";

const SAMPLE_GRID = [
  ["10,42", "10,35", "10,21", "10,08"],
  ["10,38", "10,27", "10,12", "9,96"],
  ["10,30", "10,15", "10,02", "9,88"],
  ["10,24", "10,10", "9,94", "9,81"],
];

const PREPARED_BY = "Andre Kurniawan, S.S.T., S.T.";

const num = (s: string) => parseFloat(s.replace(",", "."));

export default function Index() {
  const [file, setFile] = useState<File | null>(null);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [remoteUrl, setRemoteUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [regions, setRegions] = useState<Region[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<CanvasMode>("view");
  const [draft, setDraft] = useState<Pt[]>([]);
  const [manualLabel, setManualLabel] = useState("Batas lahan");

  const [scaleMethod, setScaleMethod] = useState<ScaleMethod>("gsd");
  const [gsdCm, setGsdCm] = useState("2,7");
  const [refLine, setRefLine] = useState<Pt[]>([]);
  const [refLen, setRefLen] = useState("10");

  const [confidence, setConfidence] = useState(40);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);

  const [plants, setPlants] = useState<Plant[]>([]);
  const [plantConf, setPlantConf] = useState(35);
  const [plantBusy, setPlantBusy] = useState(false);
  const [plantError, setPlantError] = useState<string | null>(null);
  const [onlyInside, setOnlyInside] = useState(true);
  const [showPlants, setShowPlants] = useState(true);
  const [plantAreaInput, setPlantAreaInput] = useState("");
  const [downloading, setDownloading] = useState(false);

  const [grid, setGrid] = useState<string[][]>(SAMPLE_GRID);
  const [targetMode, setTargetMode] = useState<"mean" | "custom">("mean");
  const [targetCustom, setTargetCustom] = useState("10,00");
  const [areaInput, setAreaInput] = useState("");

  useEffect(() => {
    return () => {
      if (imageSrc?.startsWith("blob:")) URL.revokeObjectURL(imageSrc);
    };
  }, [imageSrc]);

  const refPxLength = refLine.length === 2 ? dist(refLine[0], refLine[1]) : null;
  const metersPerPx = useMemo(() => {
    if (scaleMethod === "gsd") {
      const g = num(gsdCm);
      return g > 0 ? g / 100 : null;
    }
    const L = num(refLen);
    return refPxLength && L > 0 ? L / refPxLength : null;
  }, [scaleMethod, gsdCm, refLen, refPxLength]);

  const areaPx = regions.filter((r) => r.visible).reduce((s, r) => s + polygonAreaPx(r.points), 0);
  const areaM2 = metersPerPx ? areaPx * metersPerPx * metersPerPx : null;
  const measuredArea = areaM2 && areaM2 > 0 ? areaM2 : null;
  const usedArea = num(areaInput) > 0 ? num(areaInput) : (measuredArea ?? 0);

  const numGrid = grid.map((r) => r.map((v) => (Number.isFinite(num(v)) ? num(v) : null)));
  const meanVal = levelCalc(numGrid, 0, 0).mean;
  const target = targetMode === "mean" ? meanVal : Number.isFinite(num(targetCustom)) ? num(targetCustom) : meanVal;
  const result = levelCalc(numGrid, target, usedArea);

  const visibleRegions = regions.filter((r) => r.visible);
  const countedPlants =
    onlyInside && visibleRegions.length > 0
      ? plants.filter((pl) => visibleRegions.some((r) => pointInPolygon({ x: pl.cx, y: pl.cy }, r.points)))
      : plants;
  const countedIds = new Set(countedPlants.map((pl) => pl.id));
  const plantArea = num(plantAreaInput) > 0 ? num(plantAreaInput) : measuredArea;
  const plantsPerHa = plantArea && countedPlants.length ? (countedPlants.length / plantArea) * 10000 : null;

  async function imageUrlForApi(): Promise<string> {
    let url = remoteUrl;
    if (!url && file) {
      url = await uploadForRoboflow(file);
      setRemoteUrl(url);
    }
    if (!url) throw new Error("Foto belum tersedia.");
    return url;
  }

  async function detectPlants() {
    if ((!file && !remoteUrl) || !natural) return;
    setPlantBusy(true);
    setPlantError(null);
    try {
      const url = await imageUrlForApi();
      const found = await runPlants(url, natural, plantConf);
      setPlants(found);
      if (found.length === 0) toast.info("Tidak ada tanaman terdeteksi. Coba turunkan ambang keyakinan atau pakai foto lebih dekat.");
      else toast.success(`${found.length} tanaman terdeteksi.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Hitung tanaman gagal.";
      setPlantError(`${msg} Pastikan ROBOFLOW_API_KEY dan ROBOFLOW_MODEL_TANAMAN (model YOLOv11) sudah disimpan.`);
    } finally {
      setPlantBusy(false);
    }
  }

  async function downloadHtml() {
    setDownloading(true);
    try {
      const res = await fetch(`/ukur-lahan.html?v=${Date.now()}`, { cache: "no-store" });
      const text = await res.text();
      if (!res.ok || !text.includes("PREPARED_BY")) throw new Error("File HTML belum tersedia di server.");
      const blob = new Blob([text], { type: "text/html;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "ukur-lahan.html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      toast.success("File ukur-lahan.html diunduh. Di HP, buka dengan Chrome/Safari — atau pakai tombol “Buka di HP”.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unduh gagal.");
    } finally {
      setDownloading(false);
    }
  }

  function handleFile(f: File) {
    if (!f.type.startsWith("image/")) {
      toast.error("File harus berupa gambar (JPG/PNG).");
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      toast.error("Ukuran foto maksimal 10 MB.");
      return;
    }
    setFile(f);
    setImageSrc(URL.createObjectURL(f));
    setRemoteUrl(null);
    resetWork();
  }

  function handleUrl(u: string) {
    setFile(null);
    setImageSrc(u);
    setRemoteUrl(u);
    resetWork();
    toast.success("Foto dari link web dibuka.");
  }

  function resetWork() {
    setNatural(null);
    setRegions([]);
    setPlants([]);
    setPlantError(null);
    setDraft([]);
    setRefLine([]);
    setMode("view");
    setDetectError(null);
  }

  function handlePoint(p: Pt) {
    if (mode === "draw") setDraft((d) => [...d, p]);
    if (mode === "scale") {
      setRefLine((l) => {
        const next = l.length >= 2 ? [p] : [...l, p];
        if (next.length === 2) setMode("view");
        return next;
      });
    }
  }

  function finishDraft() {
    if (draft.length < 3) {
      toast.error("Poligon butuh minimal 3 titik.");
      return;
    }
    const label = manualLabel.trim() || "Area manual";
    setRegions((r) => [...r, { id: `m-${Date.now()}`, label, points: draft, source: "manual", visible: true }]);
    setDraft([]);
    setMode("view");
    toast.success(`Area "${label}" ditambahkan.`);
  }

  async function detect() {
    if ((!file && !remoteUrl) || !natural) return;
    setDetecting(true);
    setDetectError(null);
    try {
      const url = await imageUrlForApi();
      const found = await runRoboflow(url, natural, confidence, 30);
      setRegions((r) => [...r.filter((x) => x.source !== "roboflow"), ...found]);
      if (found.length === 0) toast.info("Roboflow tidak menemukan area. Coba turunkan ambang keyakinan.");
      else toast.success(`${found.length} area terdeteksi.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Deteksi gagal.";
      setDetectError(`${msg} Pastikan ROBOFLOW_API_KEY dan ROBOFLOW_MODEL sudah disimpan di Data → Secrets.`);
    } finally {
      setDetecting(false);
    }
  }

  function exportCsv() {
    const mpp = metersPerPx;
    const rows: string[][] = [
      ["Laporan", "Ukur Lahan", new Date().toLocaleDateString("id-ID"), ""],
      ["Prepared by", PREPARED_BY, "", ""],
      ["Bagian", "Nama", "Nilai", "Satuan"],
    ];
    regions.forEach((r) => {
      const a = polygonAreaPx(r.points);
      rows.push(["Area", r.label, mpp ? (a * mpp * mpp).toFixed(2) : a.toFixed(0), mpp ? "m2" : "px2"]);
    });
    rows.push(["Ringkasan", "Total luas", areaM2 !== null ? areaM2.toFixed(2) : areaPx.toFixed(0), areaM2 !== null ? "m2" : "px2"]);
    rows.push(["Tanaman", "Jumlah", String(countedPlants.length), "pohon"]);
    const byClass = new Map<string, number>();
    countedPlants.forEach((pl) => byClass.set(pl.label, (byClass.get(pl.label) ?? 0) + 1));
    byClass.forEach((v, k) => rows.push(["Tanaman", `Jenis: ${k}`, String(v), "pohon"]));
    if (plantArea && countedPlants.length) {
      rows.push(["Tanaman", "Populasi per hektar", ((countedPlants.length / plantArea) * 10000).toFixed(0), "pohon/ha"]);
      rows.push(["Tanaman", "Jarak tanam rata-rata", Math.sqrt(plantArea / countedPlants.length).toFixed(2), "m"]);
    }
    if (mpp && countedPlants.length) {
      const canopy = countedPlants.reduce((s, pl) => s + plantAreaPx(pl), 0) * mpp * mpp;
      rows.push(["Tanaman", "Rata-rata luas tajuk", (canopy / countedPlants.length).toFixed(2), "m2"]);
    }
    rows.push(["Levelling", "Luas dipakai", usedArea.toFixed(2), "m2"]);
    rows.push(["Levelling", "Elevasi rencana", target.toFixed(3), "m"]);
    rows.push(["Levelling", "Galian", result.cut.toFixed(2), "m3"]);
    rows.push(["Levelling", "Timbunan", result.fill.toFixed(2), "m3"]);
    rows.push(["Levelling", "Selisih (galian - timbunan)", (result.cut - result.fill).toFixed(2), "m3"]);
    grid.forEach((row, r) => row.forEach((v, c) => rows.push(["Elevasi", `B${r + 1}K${c + 1}`, v.replace(",", "."), "m"])));
    const csv = rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `laporan-lahan-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  return (
    <>
      <a href="#utama" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2">
        Lewati ke konten
      </a>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div>
            <h1 className="text-lg font-bold leading-tight sm:text-xl">Ukur Lahan</h1>
            <p className="text-xs text-muted-foreground sm:text-sm">Luas m², hitung tanaman (YOLOv11) dan levelling dari foto, dibantu Roboflow</p>
            <p className="mt-0.5 text-xs font-medium sm:text-sm">Prepared by: {PREPARED_BY}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <OpenOnPhone />
            <button
              type="button"
              onClick={downloadHtml}
              disabled={downloading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md border bg-background px-4 text-sm font-medium hover:bg-accent disabled:opacity-50"
            >
              {downloading ? "Menyiapkan…" : "Unduh file HTML"}
            </button>
            <a
              href="/ukur-lahan.html"
              target="_blank"
              rel="noopener"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md border bg-background px-4 text-sm font-medium hover:bg-accent"
            >
              Buka versi HTML
            </a>
          </div>
          {imageSrc && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">Ganti foto:</span>
              <ImageSourceButtons compact onFile={handleFile} onUrl={handleUrl} />
            </div>
          )}
        </div>
      </header>

      <main id="utama" className="mx-auto max-w-[1400px] space-y-4 px-4 py-4 sm:px-6 sm:py-6">
        <SummaryBar
          area={areaM2}
          areaPx={areaPx}
          cut={result.cut}
          fill={result.fill}
          plants={countedPlants.length}
          plantsDetected={plants.length > 0}
          plantsPerHa={plantsPerHa}
          onExport={exportCsv}
        />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
          <section aria-label="Foto lahan" className="min-w-0">
            <MeasureCanvas
              imageSrc={imageSrc}
              natural={natural}
              onNatural={setNatural}
              regions={regions}
              draft={draft}
              refLine={scaleMethod === "line" ? refLine : []}
              mode={mode}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onPoint={handlePoint}
              onFinishDraft={finishDraft}
              onFile={handleFile}
              onUrl={handleUrl}
              plants={showPlants ? plants : []}
              countedIds={countedIds}
            />
            {natural && (
              <p className="num mt-2 text-xs text-muted-foreground">
                {natural.w} × {natural.h} px{metersPerPx ? ` · cakupan ≈ ${(natural.w * metersPerPx).toFixed(1)} × ${(natural.h * metersPerPx).toFixed(1)} m` : ""}
              </p>
            )}
          </section>

          <aside className="rounded-lg border bg-card p-4" aria-label="Panel pengukuran">
            <Tabs defaultValue="luas">
              <TabsList className="mb-4 grid h-11 w-full grid-cols-3">
                <TabsTrigger value="luas">Luas m²</TabsTrigger>
                <TabsTrigger value="tanam">Tanaman</TabsTrigger>
                <TabsTrigger value="level">Levelling</TabsTrigger>
              </TabsList>
              <TabsContent value="tanam">
                <PlantPanel
                  hasImage={!!imageSrc && !!natural}
                  confidence={plantConf}
                  setConfidence={setPlantConf}
                  detecting={plantBusy}
                  disabled={plantBusy || detecting}
                  error={plantError}
                  onDetect={detectPlants}
                  onClear={() => setPlants([])}
                  plants={plants}
                  counted={countedPlants}
                  hasRegions={visibleRegions.length > 0}
                  onlyInside={onlyInside}
                  setOnlyInside={setOnlyInside}
                  showBoxes={showPlants}
                  setShowBoxes={setShowPlants}
                  measuredArea={measuredArea}
                  areaInput={plantAreaInput}
                  setAreaInput={setPlantAreaInput}
                  area={plantArea}
                  metersPerPx={metersPerPx}
                />
              </TabsContent>
              <TabsContent value="luas">
                <AreaPanel
                  hasImage={!!imageSrc && !!natural}
                  mode={mode}
                  setMode={(m) => {
                    setMode(m);
                    if (m === "scale") setRefLine([]);
                    if (m !== "draw") setDraft([]);
                  }}
                  scaleMethod={scaleMethod}
                  setScaleMethod={setScaleMethod}
                  gsdCm={gsdCm}
                  setGsdCm={setGsdCm}
                  refLen={refLen}
                  setRefLen={setRefLen}
                  refPxLength={refPxLength}
                  clearRef={() => setRefLine([])}
                  metersPerPx={metersPerPx}
                  confidence={confidence}
                  setConfidence={setConfidence}
                  detecting={detecting}
                  detectError={detectError}
                  onDetect={detect}
                  draftCount={draft.length}
                  onFinishDraft={finishDraft}
                  onCancelDraft={() => {
                    setDraft([]);
                    setMode("view");
                  }}
                  manualLabel={manualLabel}
                  setManualLabel={setManualLabel}
                  regions={regions}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onToggle={(id) => setRegions((rs) => rs.map((r) => (r.id === id ? { ...r, visible: !r.visible } : r)))}
                  onRemove={(id) => setRegions((rs) => rs.filter((r) => r.id !== id))}
                  onClearRoboflow={() => setRegions((rs) => rs.filter((r) => r.source !== "roboflow"))}
                />
              </TabsContent>
              <TabsContent value="level">
                <LevelingPanel
                  grid={grid}
                  setGrid={setGrid}
                  targetMode={targetMode}
                  setTargetMode={setTargetMode}
                  targetCustom={targetCustom}
                  setTargetCustom={setTargetCustom}
                  target={target}
                  measuredArea={measuredArea}
                  areaInput={areaInput}
                  setAreaInput={setAreaInput}
                  usedArea={usedArea}
                  result={result}
                />
              </TabsContent>
            </Tabs>
          </aside>
        </div>

        <footer className="pt-2 text-xs text-muted-foreground">
          Akurasi luas bergantung pada foto tegak lurus dan skala yang benar. Volume levelling memakai metode grid sederhana — untuk pekerjaan besar,
          verifikasi dengan data survei lapangan.
          <span className="mt-1 block font-medium text-foreground">Prepared by: {PREPARED_BY}</span>
        </footer>
      </main>
    </>
  );
}
