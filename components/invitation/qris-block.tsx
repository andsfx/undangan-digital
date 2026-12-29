"use client";

import { useRef, useState } from "react";
import { detectImageFormat } from "@/lib/http/file-signature";

/**
 * Gambar QRIS memakai URL bertanda tangan yang berlaku satu jam. `download`
 * pada <a> diabaikan browser untuk URL lintas origin, jadi tombol simpan
 * mengambil blob lebih dulu lalu memicu unduhan dari object URL.
 */
export function QrisBlock({
  src,
  provider,
}: {
  src: string;
  provider: string;
}) {
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const [imageFailed, setImageFailed] = useState(false);
  const saving = useRef(false);

  async function save() {
    if (saving.current) return;
    saving.current = true;
    setState("saving");
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const format = detectImageFormat(await blob.slice(0, 16).arrayBuffer());
      if (!format) throw new Error("Format gambar tidak didukung");
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      const name = provider.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "pembayaran";
      link.download = `qris-${name}.${format.ext}`;
      document.body.append(link);
      link.click();
      link.remove();
      // Beri waktu browser memulai unduhan sebelum URL dicabut.
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
      setState("idle");
    } catch {
      setState("failed");
    } finally {
      saving.current = false;
    }
  }

  return (
    <div className="inv-gift__qris">
      {/* eslint-disable-next-line @next/next/no-img-element -- URL signed dinamis, bukan aset statis */}
      <img
        className="inv-gift__qris-image"
        src={src}
        alt={`Kode QRIS ${provider}`}
        loading="lazy"
        decoding="async"
        width={220}
        height={220}
        onError={() => setImageFailed(true)}
      />
      <button
        type="button"
        className="inv-gift__copy"
        onClick={() => void save()}
        disabled={state === "saving"}
        aria-busy={state === "saving"}
      >
        {state === "saving" ? "Menyimpan…" : state === "failed" ? "Coba simpan lagi" : "Simpan QRIS"}
      </button>
      {state === "failed" ? (
        <p className="inv-gift__qris-note" role="alert">
          Gambar gagal disimpan. Coba lagi atau muat ulang halaman untuk memperbarui akses gambar.
        </p>
      ) : imageFailed ? (
        <p className="inv-gift__qris-note" role="alert">
          Gambar QRIS gagal dimuat. Muat ulang halaman untuk mencoba lagi.
        </p>
      ) : (
        <p className="inv-gift__qris-note">Pindai kode QRIS lewat aplikasi bank atau dompet digital.</p>
      )}
    </div>
  );
}
