// En web no hay tienda: siempre la de pruebas, para ver y probar el paywall (P66).
import { sandboxStore, type Store } from "./store";

let store: Store | undefined;
export const purchaseStore = (): Store | null => (store ??= sandboxStore());
