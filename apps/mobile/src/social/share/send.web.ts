// Compartir la imagen en la web (P53): el SVG se dibuja en un canvas y sale como PNG. Si el navegador sabe compartir
// archivos, abre su hoja de compartir; si no, descarga la imagen.
import { type ShareCard, SIZE } from "./card";

export type SendResult = "opened" | "downloaded" | "cancelled" | "unavailable";

function png(svg: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIZE;
      canvas.getContext("2d")!.drawImage(img, 0, 0, SIZE, SIZE);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas vacío"))), "image/png");
    };
    img.onerror = () => reject(new Error("no se pudo dibujar el SVG"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

export async function sendCard(card: ShareCard, _drawn?: unknown): Promise<SendResult> {
  const blob = await png(card.svg);
  const file = new File([blob], card.fileName, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${card.title.eu} (${card.title.es})` });
      return "opened";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      // NotAllowedError y compañía (p. ej. caducó el gesto del usuario mientras se dibujaba): se descarga.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = card.fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
