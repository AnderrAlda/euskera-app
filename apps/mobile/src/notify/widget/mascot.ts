// Pottok en el widget (P65): el widget solo lee imágenes de la carpeta que comparte con la app (en iOS, el App
// Group), así que se copia ahí una vez. Si algo falla, el widget sale sin dibujo: no es motivo para romper nada.
import { Asset } from "expo-asset";
import { Directory, File } from "expo-file-system";
import { widgetsDirectory } from "expo-widgets";

let copied: Promise<string | null> | null = null;

export function widgetMascot(): Promise<string | null> {
  if (!widgetsDirectory) return Promise.resolve(null);
  copied ??= copy().catch(() => null);
  return copied;
}

async function copy(): Promise<string> {
  const dir = new Directory(widgetsDirectory.startsWith("file://") ? widgetsDirectory : `file://${widgetsDirectory}`);
  const target = new File(dir, "pottok.png");
  if (!target.exists) {
    const [asset] = await Asset.loadAsync(require("../../../assets/images/pottok.png"));
    if (!dir.exists) dir.create({ intermediates: true });
    new File(asset.localUri!).copy(target);
  }
  return target.uri;
}
