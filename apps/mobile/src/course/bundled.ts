// El paquete A1 que viaja dentro de la app. Lo escribe `npm run content:build`; no se edita a mano.
import a1 from "./packs/A1.json";
import { parsePack } from "./pack";

export const bundled = parsePack(a1);
