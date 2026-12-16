// Compartir la imagen en el móvil (P53): el SVG dibujado se pasa a PNG (`toDataURL` de react-native-svg), se guarda en
// la caché y se abre la hoja de compartir del sistema. En la web lo hace send.web.ts.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { type ShareCard, SIZE } from "./card";

export type SendResult = "opened" | "downloaded" | "cancelled" | "unavailable";
type Drawn = { toDataURL: (cb: (base64: string) => void, options?: object) => void };
const TIMEOUT_MS = 10_000;

const isDrawn = (x: unknown): x is Drawn => typeof (x as Drawn | null)?.toDataURL === "function";

/** El PNG en base64; falla si el dibujo no responde (sin módulo nativo, el botón no se quedaría esperando). */
function toPng(drawn: Drawn) {
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("toDataURL no respondió")), TIMEOUT_MS);
    drawn.toDataURL(
      (base64) => {
        clearTimeout(timer);
        resolve(base64);
      },
      { width: SIZE, height: SIZE },
    );
  });
}

export async function sendCard(card: ShareCard, drawn: unknown): Promise<SendResult> {
  if (!isDrawn(drawn) || !(await Sharing.isAvailableAsync())) return "unavailable";
  const base64 = await toPng(drawn);
  const file = new File(Paths.cache, card.fileName);
  if (file.exists) file.delete();
  file.create();
  file.writeSync(base64, { encoding: "base64" });
  await Sharing.shareAsync(file.uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: card.title.eu });
  // shareAsync no dice si se compartió o se cerró la hoja.
  return "opened";
}
