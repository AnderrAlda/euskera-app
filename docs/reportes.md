# Reportes de ejercicios

Cuando alguien cree que su respuesta debería valer o que un ejercicio está mal, lo reporta desde la lección (`apps/mobile/src/lesson/Report.tsx`).
También se puede escribir desde el centro de ayuda (`/ayuda`, `apps/mobile/src/help/HelpScreen.tsx`, P82), con un tema: un fallo del curso, algo que no funciona, la cuenta, una idea u otra cosa.
Este documento cuenta qué pasa después, hasta que el contenido se corrige.

## Cómo llega un reporte al servidor

1. La app guarda un evento `report` en el registro local: desde la lección, `{exercise: {version, lesson, index}, text}` (`reportEvent` de `packages/core`); desde la ayuda, `{topic, text}` sin ejercicio (`supportEvent`). Máximo 500 caracteres.
2. La sincronización (P42) lo sube a `public.progress_events` como cualquier otro evento. Sin cuenta, se queda en el dispositivo hasta que la haya.
3. El trigger `on_report_event` lo copia a `public.reports` (migraciones `20261210000300_reports.sql` y `20261212000100_report_topics.sql`). Un reenvío no lo duplica.

`public.reports` no tiene permisos para `anon` ni `authenticated`: solo la leen los mantenedores, desde el panel de Supabase o con la clave `service_role`.
Borrar la cuenta borra sus reportes.
El servidor corta el texto a 500 caracteres aunque el evento llegue sin pasar por la app.
El texto es entrada de usuarios sin filtrar: léelo como texto, no lo ejecutes ni lo pegues sin revisar, y escápalo si algún día se muestra en HTML.

| Columna | Qué es |
|---|---|
| `topic` | `contenido` (los de la lección y los fallos del curso escritos en la ayuda), `app`, `cuenta`, `idea` u `otro` (también un tema desconocido). |
| `pack_version`, `lesson`, `exercise_index` | El ejercicio: versión del paquete, lección (`u_a1_01/l1`) y posición dentro de ella. Nulos en los mensajes de la ayuda. |
| `text` | Lo que escribió el usuario. |
| `reported_at`, `received_at` | Cuándo lo hizo y cuándo llegó. |
| `status` | `nuevo`, `confirmado` o `descartado`. |
| `rule` | Id de la regla de `content/rules/` que nació del reporte, si la hay. |
| `note` | Nota libre del mantenedor (por qué se descarta, qué se cambió). |

Para ver los fallos de contenido pendientes (los de la ayuda tienen `lesson` nulo: el usuario dice en el texto dónde está):

```sql
select received_at, pack_version, lesson, exercise_index, text
from public.reports where status = 'nuevo' and topic = 'contenido' order by received_at;
```

Los demás temas son consultas de soporte, no contenido: se leen con `topic <> 'contenido'` y se cierran igual (`confirmado` si llevan a un cambio o una issue, con la referencia en `note`; `descartado` si no). Aún no hay forma de contestar al usuario desde aquí.

## Cómo se revisa

1. Abre el ejercicio (en los de la ayuda, búscalo por lo que cuenta el texto): busca la lección en `content/<nivel>/` (`lesson` es `<unidad>/<lección>`) y cuenta `exercise_index` desde 0. Si `pack_version` no es la actual, mira el paquete de esa versión: puede que ya esté corregido.
2. Decide:
   - **Descartado**: el contenido está bien. `status = 'descartado'` y el motivo en `note`.
   - **Confirmado, caso suelto**: falta una respuesta aceptada o hay una errata. Corrige el YAML de la frase (añadir la traducción a `es` o la variante a `euAccepted`, arreglar la frase…), `npm run content:build` y PR. `status = 'confirmado'` y en `note` el PR.
   - **Confirmado, error que se puede repetir**: además de corregir el caso, conviértelo en una regla (abajo) para que el validador lo detenga en todo el contenido futuro. `status = 'confirmado'` y `rule = '<id de la regla>'`.

## De reporte a regla

Las reglas del validador son datos en `content/rules/validador.yaml`. Cada una lleva su caso de prueba:

```yaml
  - id: signos-de-apertura                 # minúsculas, cifras y guiones; es lo que va en reports.rule
    why: "Regla de ejemplo de un reporte (docs/reportes.md): «¿Zer hartuko duzu?». …"
    on: eu                                 # eu = el texto de la frase; audio = `spoken` si la hay, si no `eu`
    pattern: "[¿¡]"                        # expresión regular (flag u) que NO puede aparecer
    message: "el texto en euskera lleva ¿ o ¡: …"
    triggers: ["¿Zer hartuko duzu?", "¡Kaixo!"]   # casos que debe detener: el texto del reporte va aquí
    passes: ["Zer hartuko duzu?", "Kaixo, Mikel!"] # casos parecidos que debe dejar pasar
```

1. Escribe la regla con el texto reportado en `triggers` y en `why` de dónde sale (fecha y resumen del reporte; nunca datos del usuario).
2. Añade a `passes` las formas correctas más parecidas, para que la regla no detenga contenido bueno.
3. `npm run content:build`. La compilación falla si la regla no detiene alguno de sus `triggers`, si detiene alguno de sus `passes`, o si algún texto del curso la incumple (el error señala archivo, ruta y `[id]`). Corrige el contenido hasta que pase.
4. `npm test -w @euskera/pipeline`: `pipeline/src/rules/language.test.ts` genera un test por cada `trigger` de cada regla, que mete ese texto en una frase real y comprueba que la compilación se detiene. No hace falta escribir el test a mano.
5. PR con la regla y la corrección del contenido; al mergear, marca el reporte como confirmado con su `rule`.

Si el error no se puede expresar como una expresión regular (una traducción que falta, una respuesta que el corrector no acepta), el caso de prueba es el propio contenido: añade la forma a `es` o `euAccepted` y, si es un patrón del corrector, un test en `packages/core`.

`signos-de-apertura` es la regla de ejemplo de este flujo.
