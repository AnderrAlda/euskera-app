// Elegir la foto de la galería y dejarla en un JPEG cuadrado de PHOTO_SIZE px antes de subirla (#133).
// En iOS el selector del sistema no pide permiso de fotos; en web abre el selector de archivos.
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { fromBase64 } from "./photo";

export const PHOTO_SIZE = 512;

/** Los bytes del JPEG listo para subir, o null si se cancela. */
export async function pickPhoto(): Promise<Uint8Array | null> {
  const res = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;
  // allowsEditing no recorta en web ni garantiza el cuadrado: se recorta al centro aquí.
  const side = Math.min(asset.width, asset.height);
  const ctx = ImageManipulator.manipulate(asset.uri).crop({
    originX: Math.floor((asset.width - side) / 2),
    originY: Math.floor((asset.height - side) / 2),
    width: side,
    height: side,
  });
  if (side > PHOTO_SIZE) ctx.resize({ width: PHOTO_SIZE, height: PHOTO_SIZE });
  const image = await ctx.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!base64) throw new Error("sin imagen");
  return fromBase64(base64);
}
