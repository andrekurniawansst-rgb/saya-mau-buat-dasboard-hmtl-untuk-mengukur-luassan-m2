import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCapture: (f: File) => void;
};

export default function CameraDialog({ open, onOpenChange, onCapture }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Browser ini tidak mendukung kamera langsung. Gunakan tombol “Buka aplikasi kamera” di bawah.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.play().catch(() => {});
        }
      })
      .catch((e: unknown) => {
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan kamera di pengaturan browser, atau pakai tombol “Buka aplikasi kamera”."
            : name === "NotFoundError"
              ? "Kamera tidak ditemukan di perangkat ini."
              : "Kamera tidak bisa dibuka. Pakai tombol “Buka aplikasi kamera” di bawah.",
        );
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, facing]);

  function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `kamera-${Date.now()}.jpg`, { type: "image/jpeg" }));
        onOpenChange(false);
      },
      "image/jpeg",
      0.92,
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Ambil foto lahan</DialogTitle>
          <DialogDescription>Arahkan kamera tegak lurus ke tanah. Kamera belakang dipakai jika tersedia.</DialogDescription>
        </DialogHeader>

        {error ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : (
          <div className="relative overflow-hidden rounded-lg bg-[#1C2321]">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              onLoadedData={() => setReady(true)}
              className="block aspect-[4/3] w-full object-contain"
              aria-label="Pratinjau kamera"
            />
            {!ready && (
              <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Membuka kamera…
              </div>
            )}
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          {!error && (
            <Button type="button" className="h-11" disabled={!ready} onClick={capture}>
              <Camera aria-hidden="true" /> Ambil foto
            </Button>
          )}
          {!error && (
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
            >
              <SwitchCamera aria-hidden="true" /> Ganti kamera
            </Button>
          )}
          <label className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border bg-background px-4 text-sm font-medium hover:bg-accent focus-within:ring-2 focus-within:ring-ring sm:col-span-2">
            <Camera className="size-4" aria-hidden="true" /> Buka aplikasi kamera HP
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) {
                  onCapture(f);
                  onOpenChange(false);
                }
              }}
            />
          </label>
        </div>
      </DialogContent>
    </Dialog>
  );
}
