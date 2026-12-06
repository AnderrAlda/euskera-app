# Roadmap

Solo recoge compromisos ya decididos. Cada fase se detalla cuando empieza.

## Ahora: cimientos

- Proyecto Expo con `packages/core` y verificación antes de cualquier funcionalidad (ADR 0001).
- Verificación solo en iOS:
  - `npm run verify:fast`: Expo web con Playwright y capturas.
  - `npm run verify`: simulador de iOS con Maestro, capturas y vídeo.
  - Un PR solo se marca como listo tras verificar su último commit; `scripts/pr-guard.mjs` lo exige. En macOS vale `npm run verify`. En una máquina sin simulador, como el servidor Linux de los turnos autónomos, vale `npm run verify:fast`, y el PR lo dice.
  - Los PRs que tocan audio, voz, notificaciones, compras, gestos o teclado solo cuentan como verificados en el simulador o en el iPhone. Si se fusionan verificados solo en web, el PR lo dice y el operador lo comprueba después en el iPhone.
- Android: la CI compila la app de Android en Release en cada PR, para detectar si se rompe. No se ejecuta.

## Fase de lanzamiento

- **Verificación en Android.** Los mismos flujos de Maestro en un emulador de Android (en CI o en una máquina con más memoria) y en un Android de gama baja real. Cierra los puntos del ADR 0001 que hoy solo se comprueban en iOS.
