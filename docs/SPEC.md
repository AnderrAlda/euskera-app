# Especificación — v1

Índice de la especificación de la app. **No la sustituye ni la repite**: cada sección
resume en pocas líneas y enlaza al documento que manda. Si este índice y un documento
enlazado no coinciden, manda el documento enlazado y este índice se corrige.

## Objetivo

Una app móvil para aprender euskera batua desde castellano, de A1 a B2, en ratos de
5-10 minutos, con el bucle de aprendizaje y las mecánicas de enganche de Duolingo pero
con alma vasca, tono adulto y marca propia. Usuarios: adultos hispanohablantes que lo
necesitan para trabajo (perfiles lingüísticos), familia, vivir en Euskal Herria o identidad.

- Quién, qué y qué no puede parecer: [VISION.md](VISION.md).
- Inventario de funcionalidades, área por área: [PRODUCT.md](PRODUCT.md) (14 áreas, más
  "Fuera de alcance").
- Tono, elenco y lo que no se escribe en el curso: [contenido.md](contenido.md).

## Criterios de terminado

Los manda [VISION.md · Cómo sé que la app está terminada](VISION.md#cómo-sé-que-la-app-está-terminada)
y, para cada lección, [VISION.md · Cómo sé que una lección está bien](VISION.md#cómo-sé-que-una-lección-está-bien).
En resumen: todas las filas de PRODUCT.md hechas y verificadas, contenido A1-B2 aprobado
por el pipeline, publicada en las dos tiendas, `npm run verify` entero en iOS y Android,
sin bugs críticos, accesible, y los reportes de usuarios convertidos en reglas del validador.

## Arquitectura

[ARCHITECTURE.md](ARCHITECTURE.md): tres partes, cada una dueña de un tipo de dato.

| Parte | Dónde | Qué es |
|---|---|---|
| Contenido | `content/` → `pipeline/` → paquete JSON + audio | YAML validado y compilado a un paquete inmutable |
| Lógica pura | `packages/schema`, `packages/core` | Esquema del contenido; corrector, repetición espaciada, derivación de estado, recompensas |
| App | `apps/mobile` (Expo) | Pantallas y adaptadores; nunca calcula XP, racha ni corrección |
| Servidor | `supabase/` (migraciones, RLS y tests pgTAP; job `database` de la CI) | Cuentas, copia de eventos, social, suscripción |

Decisiones difíciles de revertir, con su estado en la tabla de ARCHITECTURE.md:

| ADR | Decisión |
|---|---|
| [0001](adr/0001-stack.md) | Expo SDK 58 + TypeScript, monorepo con npm workspaces |
| [0002](adr/0002-backend.md) | Supabase en la UE (provisional hasta P45) |
| [0003](adr/0003-formato-contenido.md) | YAML compilado a JSON con esquema compartido |
| [0004](adr/0004-voz.md) | Voz StyleTTS2-eu pregenerada y filtrada por dos jueces ASR |
| [0005](adr/0005-estado-offline.md) | Progreso como registro de eventos y estado derivado puro |
| [0006](adr/0006-reconocimiento-voz.md) | Reconocimiento de voz wav2vec2 int8 en el dispositivo |

Marca: [marca/README.md](marca/README.md) (tres propuestas; la elección la hace el operador, P11).

## Comandos

| Qué | Comando |
|---|---|
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` |
| Tests unitarios (vitest por paquete + scripts) | `npm test` |
| Compilar el contenido | `npm run content:build` |
| Verificación web (typecheck, tests, export web, Playwright, sello `.verify/web.json`) | `npm run verify:fast` |
| Verificación en el simulador de iOS con Maestro (macOS) | `npm run verify` |
| Orden de las issues del roadmap | `node scripts/roadmap-issues.mjs --check` / `--next` |

## Plan y reglas de trabajo

[roadmap.md](roadmap.md): 83 PR (P01-P83) en 12 fases, cada uno con `Depende de`, `Se ve`
y `Verificación`, y una issue de GitHub por entrada. Las reglas de cada PR (un cambio,
sus pruebas, prueba en vivo, merge al pasar CI, etiqueta `necesita-operador`) están en
[roadmap.md · Reglas para cada PR](roadmap.md#reglas-para-cada-pr). Las instrucciones
para agentes de la app están en `apps/mobile/AGENTS.md`.

## Límites

- **Siempre:** lógica de negocio en `packages/core`, pura y con tests; contenido solo por el
  pipeline, sin excepciones; cada pantalla accesible (lector, tamaño de letra, modo oscuro);
  si un PR cambia el contrato de ARCHITECTURE.md o de un ADR, cambia el documento en el mismo PR.
- **Preguntar al operador** (`necesita-operador`): credenciales y cuentas de terceros, pagos,
  elección de marca, decisiones de producto ambiguas.
- **Nunca:** claves o `.env` reales en el repo (es público); nada copiado de Duolingo
  (mascota, verde, textos, nombres de mecánicas); cambiar un test o un criterio para que pase.

## Fuera de alcance

Lo lista [PRODUCT.md · Fuera de alcance](PRODUCT.md#fuera-de-alcance): otros idiomas,
otros cursos, examen certificado propio, herramientas para centros e integraciones con
perfiles profesionales.

## Huecos y contradicciones detectados

Anotados al crear este índice (2026-12-08). Ninguno bloquea el trabajo actual; se
corrigen en el documento que manda cuando un PR toque esa parte.

1. **Android en CI.** [roadmap.md](roadmap.md#reglas-para-cada-pr) dice que la CI compila
   Android "pero no la ejecuta hasta P80". En cambio el job `android` de
   `.github/workflows/ci.yml` ya instala el APK en un emulador y recorre `e2e/*.yaml` con
   Maestro (`scripts/verify-android.sh`), y el ADR 0001 lo da por comprobado. Lo que le queda
   a P80 es ampliar los flujos de Maestro, no ponerlos en marcha.
2. **`npm run verify` en Android.** VISION pide que `npm run verify` pase entero en iOS y
   Android, pero el script solo ejecuta `scripts/verify-ios.sh`; Android se verifica con
   `scripts/verify-android.sh` dentro de la CI. El criterio se cumple con los dos, no con un
   solo comando.
3. **`supabase/`.** Existe desde P40 con perfiles y eventos; las funciones edge (ligas, sync,
   webhooks) que cita ARCHITECTURE.md llegan en issues posteriores.
4. **Nombres de mecánicas.** PRODUCT.md usa nombres de trabajo y exige nombres propios con
   raíz vasca elegidos entre 3 propuestas; hasta que el operador elija (P11,
   `necesita-operador`), las pantallas usan nombres de trabajo provisionales.
5. **Verificación en el dispositivo.** Audio, voz, notificaciones, compras, gestos y teclado
   solo cuentan como verificados en simulador o iPhone; en los turnos de Linux se fusionan
   verificados en web y quedan pendientes de comprobación del operador (issue #5 y las
   casillas de cada PR).
