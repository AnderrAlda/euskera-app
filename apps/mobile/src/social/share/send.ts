// Compartir la imagen en el móvil (P53): el SVG dibujado se pasa a PNG (`toDataURL` de react-native-svg), se guarda en
// la caché y se abre la hoja de compartir del sistema. En la web lo hace send.web.ts.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { type ShareCard, SIZE } from "./card";

export type SendResult = "shared" | "downloaded" | "cancelled" | "unavailable";
type Drawn = { toDataURL: (cb: (base64: string) => void, options?: object) => void };

export async function sendCard(card: ShareCard, drawn: unknown): Promise<SendResult> {
  if (!(await Sharing.isAvailableAsync()) || !drawn) return "unavailable";
  const base64 = await new Promise<string>((resolve) => (drawn as Drawn).toDataURL(resolve, { width: SIZE, height: SIZE }));
  const file = new File(Paths.cache, card.fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(base64, { encoding: "base64" });
  await Sharing.shareAsync(file.uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: card.title.eu });
  return "shared";
}
