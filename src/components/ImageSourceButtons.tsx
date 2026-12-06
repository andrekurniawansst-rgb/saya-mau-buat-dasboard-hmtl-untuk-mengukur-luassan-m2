import { useState } from "react";
import { Camera, Globe, ImageUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CameraDialog from "@/components/CameraDialog";
import { cn } from "@/lib/utils";

type Props = {
  onFile: (f: File) => void;
  onUrl: (url: string) => void;
  compact?: boolean;
  className?: string;
};

export default function ImageSourceButtons({ onFile, onUrl, compact, className }: Props) {
  const [camOpen, setCamOpen] = useState(false);
  const [urlOpen, setUrlOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function openUrl(e: React.FormEvent) {
    e.preventDefault();
    const u = url.trim();
    if (!/^https?:\/\/\S+$/i.test(u)) {
      setUrlError("Masukkan link lengkap yang diawali https://");
      return;
    }
    setUrlError(null);
    setLoading(true);
    const img = new Image();
    img.onload = () => {
      setLoading(false);
      onUrl(u);
      setUrlOpen(false);
      setUrl("");
    };
    img.onerror = () => {
      setLoading(false);
      setUrlError("Gambar tidak bisa dibuka. Pastikan link langsung ke file gambar (JPG/PNG) dan bisa diakses publik.");
    };
    img.src = u;
  }

  const btn = cn("h-11", compact ? "px-3" : "w-full");

  return (
    <>
      <div className={cn(compact ? "flex flex-wrap gap-2" : "grid w-full max-w-md gap-2 sm:grid-cols-3", className)}>
        <Button type="button" className={btn} onClick={() => setCamOpen(true)}>
          <Camera aria-hidden="true" /> {compact ? "Kamera" : "Buka kamera"}
        </Button>
        <label
          className={cn(
            "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border bg-background px-3 text-sm font-medium hover:bg-accent focus-within:ring-2 focus-within:ring-ring",
            !compact && "w-full",
          )}
        >
          <ImageUp className="size-4" aria-hidden="true" /> {compact ? "Galeri" : "Pilih file"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = "";
            }}
          />
        </label>
        <Button type="button" variant="outline" className={btn} onClick={() => setUrlOpen(true)}>
          <Globe aria-hidden="true" /> {compact ? "Link web" : "Dari link web"}
        </Button>
      </div>

      <CameraDialog open={camOpen} onOpenChange={setCamOpen} onCapture={onFile} />

      <Dialog open={urlOpen} onOpenChange={setUrlOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buka foto dari link web</DialogTitle>
            <DialogDescription>Tempel link gambar yang bisa diakses publik, misalnya ortofoto atau foto drone yang sudah diunggah.</DialogDescription>
          </DialogHeader>
          <form onSubmit={openUrl} className="space-y-3" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="img-url">Link gambar</Label>
              <Input
                id="img-url"
                type="url"
                inputMode="url"
                placeholder="https://…/foto-lahan.jpg"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                aria-invalid={!!urlError}
                aria-describedby={urlError ? "img-url-err" : undefined}
                className="h-11"
              />
              {urlError && (
                <p id="img-url-err" className="text-sm text-destructive">
                  {urlError}
                </p>
              )}
            </div>
            <Button type="submit" className="h-11 w-full" disabled={loading}>
              {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Globe aria-hidden="true" />}
              {loading ? "Membuka…" : "Buka foto"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
