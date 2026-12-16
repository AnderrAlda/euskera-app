// Qué tienda usa el móvil (P66). La de RevenueCat (`react-native-purchases`) entra cuando el operador cree la cuenta
// y los productos; hasta entonces se instala en la ranura `__premiumStore` y, en desarrollo, vale la de pruebas.
import { sandboxStore, type Store } from "./store";

let dev: Store | undefined;
export function purchaseStore(): Store | null {
  const installed = (globalThis as { __premiumStore?: Store }).__premiumStore;
  if (installed) return installed;
  return __DEV__ ? (dev ??= sandboxStore()) : null;
}
