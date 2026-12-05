# 0001. Stack de la app: Expo (React Native) y TypeScript

- **Estado:** provisional
- **Fecha:** 2026-12-05

## Contexto

La app sale en iOS y Android. `npm run verify` tiene que pasar en las dos plataformas, y eso ya sugiere un toolchain de Node. Necesitamos audio sin red, grabación de voz, SQLite local, notificaciones, widgets, compras dentro de la app y accesibilidad nativa (VoiceOver y TalkBack).

El pipeline de contenido corre en Node. Si la app también es TypeScript, el esquema del contenido y la lógica pura (corrector, repetición espaciada, derivación del progreso) se escriben una sola vez. Esa misma lógica la usan la app, el pipeline y las funciones del servidor.

## Decisión

- **App:** Expo (React Native) con TypeScript estricto y Expo Router.
- **Repositorio:** monorepo con npm workspaces (`packages/schema`, `packages/core`, `pipeline`, `apps/mobile`, `supabase`).
- **Librerías:** `expo-sqlite` para el registro de eventos y `expo-audio` para reproducción y grabación. Las notificaciones locales y push van con `expo-notifications`. Las compras van con RevenueCat (`react-native-purchases`).
- **Builds:** EAS Build y EAS Submit.
- **Pruebas:** Vitest para `packages/*` y Maestro para los flujos E2E de `npm run verify` en simuladores de iOS y Android.

## Alternativas

- **Flutter.** Tiene un rendimiento de animación excelente y buena accesibilidad. Lo descartamos porque obliga a duplicar en Dart el esquema y la lógica que el pipeline y el servidor escriben en TypeScript, y eso deja dos dueños para la misma regla.
- **Nativo (Swift y Kotlin).** Da la mejor integración con widgets y reconocimiento de voz, pero son dos bases de código para un equipo pequeño. Lo descartamos.

## Consecuencias

- El widget de pantalla de inicio necesita código nativo (WidgetKit y Glance) mediante un módulo de Expo. Es un coste conocido y acotado.
- Las animaciones de mascota y celebraciones irán con Rive o Lottie. Hay que validar el rendimiento en Android de gama baja.

## Qué falta para cerrarla

No hay prototipo, y no se hará uno desechable. La decisión se cierra cuando exista el proyecto Expo real del repositorio y su verificación demuestre en un iPhone y en un Android de gama baja estas cinco cosas:

1. Reproduce un clip del paquete sin red en menos de 150 ms desde el toque.
2. Graba 5 segundos de voz y la manda al adaptador de reconocimiento.
3. Escribe y lee 10 000 eventos en SQLite y deriva el estado en menos de 100 ms.
4. VoiceOver y TalkBack leen un texto marcado como euskera con voz en euskera.
5. Un flujo de Maestro completa una lección en los dos simuladores.
