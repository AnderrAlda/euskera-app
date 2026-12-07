# 0001. Stack de la app: Expo (React Native) y TypeScript

- **Estado:** aceptado.
  - Comprobado con el proyecto real: la app compila en iOS y Android, pasa los flujos de Maestro en un emulador de Android en CI, `packages/core` se comparte entre la app y Node, y `npm run verify` recorre la app en el simulador de iOS.
  - Pendiente con su funcionalidad: audio sin red, grabación, SQLite y VoiceOver en euskera ([#5](https://github.com/AnderrAlda/euskera-app/issues/5)). Ninguna obliga a cambiar de stack.
- **Fecha:** 2026-12-05

## Contexto

La app sale en iOS y Android. Necesitamos audio sin red, grabación de voz, SQLite local, notificaciones, widgets, compras dentro de la app y accesibilidad nativa (VoiceOver y TalkBack).

El pipeline de contenido corre en Node. Si la app también es TypeScript, el esquema del contenido y la lógica pura (corrector, repetición espaciada, derivación del progreso) se escriben una sola vez. Esa misma lógica la usan la app, el pipeline y las funciones del servidor.

El Mac de desarrollo tiene 8 GB de RAM. Un simulador de iOS, Metro y un emulador de Android a la vez no caben.

## Decisión

- **App:** Expo SDK 58 (React Native 0.88, React 19.3) con TypeScript estricto y Expo Router.
- **Proyectos nativos generados.** `ios/` y `android/` se generan con `expo prebuild` y no se versionan. La configuración nativa vive en `app.json` y en plugins de Expo.
- **Repositorio:** monorepo con npm workspaces. Hoy existen `apps/mobile` y `packages/core`. `packages/schema`, `pipeline` y `supabase` se crean cuando tengan su primer uso.
- **Librerías previstas:** `expo-sqlite` para el registro de eventos y `expo-audio` para reproducción y grabación. Las notificaciones locales y push van con `expo-notifications` y las compras con RevenueCat (`react-native-purchases`). Cada una entra con su funcionalidad, con `npx expo install`.
- **Builds de tienda:** EAS Build y EAS Submit.
- **Pruebas:**
  - Vitest para `packages/*`.
  - `npm run verify:fast`: exportación web estática y Playwright, con capturas. En macOS sirve para iterar. En una máquina sin simulador de iOS, como el servidor Linux de los turnos autónomos, es la verificación que marca un PR como listo, y el PR lo dice.
  - `npm run verify`: compilación Release en el simulador de iOS y flujos de Maestro (`e2e/*.yaml`), con capturas y vídeo. En macOS es la verificación que marca un PR como listo: `scripts/pr-guard.mjs` exige su sello en el commit del PR. Los PRs que tocan audio, voz, notificaciones, compras, gestos o teclado solo quedan verificados así o en el iPhone, porque la web no tiene esas APIs. Si se fusionan verificados solo en web, el PR lo dice y el operador los comprueba después en el iPhone.
  - Android: la CI compila la app en Release, la instala en un emulador y recorre los mismos flujos de Maestro (`e2e/*.yaml`) con `scripts/verify-android.sh`. Corre en main y en los PR que tocan la app. El operador prueba además en un Android real de gama baja.

## Qué cambió respecto a la versión provisional

- **Verificación solo en iOS.** Antes, `npm run verify` tenía que pasar en simuladores de iOS y Android. Con 8 GB no caben los dos, y ejecutar Android solo en CI duplicaría cada flujo sin que nadie lo itere. Android se verifica solo en CI, con los mismos flujos de Maestro que iOS (P80).
- **Compilación Release en la verificación.** El JS va dentro de la app, así que la verificación no necesita Metro. Se ahorra memoria y se prueba el mismo paquete que se publica.
- **Criterios de cierre.** Los cinco puntos que pedía la versión provisional eran capacidades de funcionalidades que todavía no existen. Montarlas ahora sería escribir funcionalidades antes de la verificación. El riesgo del stack era si Expo compila, comparte código con Node y se puede verificar de forma automática, y eso está comprobado. Las capacidades se comprueban con su funcionalidad en [#5](https://github.com/AnderrAlda/euskera-app/issues/5). Si una falla, se cambia de librería o se escribe un módulo nativo de Expo.

## Pruebas realizadas (medido)

| Prueba | Resultado |
|---|---|
| `packages/core` desde la app y desde Vitest en Node | La pantalla de prueba usa `grade` de `@euskera/core`. 3 de 3 tests pasan. |
| `npm run verify:fast` | El recorrido de Playwright pasa en 4,3 s tras la exportación, con 3 capturas. |
| `npm run verify` en el iPhone 16 (iOS 18) | Compila en Release, pasa el flujo en 30 s y graba vídeo. Al terminar, el simulador queda apagado y no queda Metro. |
| Botón "Egiaztatu" roto a propósito | `verify:fast` falla porque no aparece el veredicto. `verify` falla con `Assertion is false: "Ez. Erantzun zuzena: Kaixo", id: verdict is visible`. Ninguno escribe el sello. |
| Compilación de Android en CI | `assembleRelease` pasa en GitHub Actions en 19 min 31 s (PR #4). |
| Maestro en el emulador de Android en CI | Con la caché de Gradle, `assembleRelease` para x86_64 tarda 4 min 48 s y el job entero 8 min. El flujo pasa en 18 s, con 3 capturas (PR #101). |
| Flujo de Maestro roto a propósito en CI | El check `android` falla con `Assertion is false: "Zuzena roto a propósito", id: verdict is visible` (PR #101). |
| Registro de progreso con `expo-sqlite` en web (Chromium headless, servidor de 2 núcleos) | La ruta `/medir` lee y deriva 10 000 eventos en 47 ms. Escribirlos en una transacción, con un `INSERT` por evento, tarda 3,2 s; una lección escribe uno. Falta medirlo en el iPhone (#5). |

## Alternativas

- **Flutter.** Tiene un rendimiento de animación excelente y buena accesibilidad. Lo descartamos porque obliga a duplicar en Dart el esquema y la lógica que el pipeline y el servidor escriben en TypeScript, y eso deja dos dueños para la misma regla.
- **Nativo (Swift y Kotlin).** Da la mejor integración con widgets y reconocimiento de voz, pero son dos bases de código para un equipo pequeño. Lo descartamos.
- **Detox en vez de Maestro.** Detox necesita una compilación de pruebas aparte y se integra en el código de la app. Maestro prueba el mismo binario Release desde fuera, con flujos en YAML.

## Consecuencias

- El widget de pantalla de inicio necesita código nativo (WidgetKit y Glance) mediante un módulo de Expo. Es un coste conocido y acotado.
- Las animaciones de mascota y celebraciones irán con Rive o Lottie. El rendimiento en Android de gama baja se mide en la fase de lanzamiento.
- Un fallo que solo ocurre en Android al ejecutar la app se detecta solo si un flujo de Maestro lo recorre. Nadie itera esos flujos en local en Android.
- Cada `npm run verify` compila en Release. La primera compilación es lenta. Las siguientes reutilizan `.verify/ios-build`.
- El identificador `eus.euskera.app` de `app.json` es provisional. Hay que fijarlo antes de la primera subida a las tiendas, porque después no se puede cambiar.
