import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function OpenOnPhone() {
  const [open, setOpen] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/ukur-lahan.html` : "/ukur-lahan.html";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link disalin. Kirim ke HP lewat WhatsApp, lalu buka di Chrome/Safari.");
    } catch {
      toast.error("Link tidak bisa disalin otomatis. Salin manual dari kotak di atas.");
    }
  }

  return (
    <>
      <Button type="button" className="h-11" onClick={() => setOpen(true)}>
        <Smartphone aria-hidden="true" /> Buka di HP
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Buka Ukur Lahan di HP</DialogTitle>
            <DialogDescription>Pindai QR ini dengan kamera HP. Halaman terbuka di browser, dan kamera serta Roboflow langsung bisa dipakai.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-center rounded-lg border bg-white p-4">
            <QRCodeSVG value={url} size={200} level="M" aria-label="QR code link Ukur Lahan" />
          </div>
          <div className="space-y-2">
            <p className="num break-all rounded-md bg-muted px-3 py-2 text-xs">{url}</p>
            <Button type="button" variant="outline" className="h-11 w-full" onClick={copy}>
              <Copy aria-hidden="true" /> Salin link
            </Button>
          </div>
          <div className="space-y-1 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Kenapa jangan kirim file .html ke HP?</p>
            <p>
              Kalau file dibuka dari WhatsApp, File Manager (HTML Viewer) atau aplikasi Files di iPhone, JavaScript tidak berjalan dan tombolnya tidak
              bisa dipakai. Kamera juga hanya bisa dibuka di alamat https. Membuka lewat link di atas menghindari kedua masalah ini.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
