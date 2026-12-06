# 0003. Formato del contenido: YAML compilado a paquetes JSON con esquema compartido

- **Estado:** aceptado, comprobado con prototipo
- **Fecha:** 2026-12-05

## Contexto

Todo el curso, de A1 a B2, pasa por un pipeline automático que no admite excepciones. El formato tiene que cubrir cada ejercicio y contenido de PRODUCT.md y servir sin red. También tiene que permitir lo que la visión pide al corregir:

- Aceptar el orden libre del euskera.
- Distinguir una errata de un error de gramática.
- Explicar por qué una respuesta está mal.

Cambiar el formato cuando ya existe el curso obliga a migrar todo el contenido. Por eso es difícil de revertir.

## Decisión

- **Fuente:** YAML en `content/`, una carpeta por unidad. Lo genera Opus a partir de un encargo (`pipeline/units/`) y lo aprueba el pipeline sin revisión humana. Ver "Cambio del 2026-12-06".
- **Esquema:** zod en `packages/schema`. Los tipos de TypeScript se derivan del esquema. La app, el pipeline y el servidor importan el mismo paquete.
- **Salida:** un paquete JSON inmutable por nivel MCER, con manifiesto de audio y versión.
- **Modelo:**
  - Las frases son la unidad. Cada una lleva tokens con lema, glosa en castellano, frontera raíz-sufijo (`stem`) y etiquetas gramaticales.
  - Los ejercicios son una unión discriminada por `kind` (11 tipos) que apunta a frases y palabras por id.
  - Las respuestas aceptadas son patrones: `[a|b]` para alternativas, `[a|]` para una parte opcional y `{x / y}` para cualquier orden.
  - Cada frase puede llevar respuestas incorrectas previstas, con su explicación y su etiqueta gramatical.
  - Lecciones, puntos de control, maestría, repaso de unidad y prueba de salto son el mismo tipo `Lesson` con un `kind` distinto.
  - Historias, episodios de audio, conversaciones guiadas (grafo de nodos), llamadas con IA (escenario y objetivos), escenas explorables, módulos de gramática, banco de la prueba de nivel y series de examen tienen cada uno su tipo.
- **Contenido derivado:** lo que se deriva no se escribe. Tarjetas, contrarreloj, práctica de escucha y habla, repaso y práctica de errores se generan a partir de palabras, frases y eventos.

## Prueba

Prototipo desechable en [`evidencia/formato/`](evidencia/formato/) (`schema.ts`, `sample.yaml`, `grade.ts`, `coverage.ts`, `neg.ts`). Los pasos para reejecutarlo están en [`evidencia/README.md`](evidencia/README.md). El paquete de muestra tiene una instancia de cada construcción con frases reales del curso. El script `coverage.ts` lee `docs/PRODUCT.md` y falla si una fila de contenido de las secciones 2 a 6 (y la prueba de nivel) no apunta a una ruta del paquete que exista y valide, o no declara por qué es derivada o de ejecución.

Resultado (medido):

- **Cobertura:** 50 de 50 filas cubiertas. 38 son contenido en el paquete y 12 son derivadas o de ejecución, cada una con su motivo.
- **Corrector:** 9 de 9 casos dan el veredicto esperado.
  - `Mendira noa gaur` es correcto por orden libre.
  - `gaur mensira noa` es errata, porque el fallo está en la raíz.
  - `gaur mendian noa` es error y lleva la explicación del alativo.
  - `etxea nago` está a distancia 1 de la respuesta, pero el fallo está en el sufijo, así que es error y lleva su explicación.
  - `ni kafe bat nahi dut` es error y lleva la explicación del ergativo.
  - `kafe bat nahi dut` es correcto, con el sujeto omitido.
- **Esquema:** rechaza los 5 casos ilegales probados: 8 palabras nuevas, dos opciones correctas, un tipo de ejercicio inventado, nivel C1 y una explicación vacía.

La prueba encontró dos problemas, y los dos cambian el diseño:

1. Con distancia de Levenshtein, una letra transpuesta (`extean` por `etxean`) cuenta como 2 y se marcaba como error. El corrector usa distancia de Damerau (la transposición cuenta 1). Tras el cambio, ese caso da errata.
2. El esquema no comprueba que los ids referenciados existan. El pipeline tiene una fase propia de integridad referencial (ver ARCHITECTURE.md).

## Alternativas

- **Contenido en base de datos con un CMS.** Es más cómodo para quien no programa. Lo descartamos porque no se versiona en el repositorio, no pasa por PR ni por CI y no funciona sin red sin construir igualmente un paquete.
- **Lista explícita de todas las respuestas aceptadas.** Es más simple, pero el orden libre multiplica las variantes y escribirlas a mano produce omisiones.

## Consecuencias

- Los tokens llevan `stem`. Los escribe el generador y los revisa el panel de modelos; nadie los corrige a mano.
- Los patrones `{...}` crecen de forma factorial. El pipeline limita cada frase a 4 trozos permutables.

## Cambio del 2026-12-06: el contenido lo generan y lo aprueban modelos

La versión anterior decía que el YAML lo escriben personas y que un autor revisa los `stem`. Eso choca con la regla del proyecto: nadie corrige euskera a mano. Ahora el pipeline (`pipeline/`) hace esto:

1. **Generación.** Opus escribe la unidad a partir de un encargo: situación, lecciones y foco de cada una. Solo escribe palabras, frases, explicaciones, guía y notas. Los ejercicios se derivan con código de las frases y palabras de cada lección.
2. **Comprobaciones deterministas por ítem:** esquema, ids, cifras (el texto con audio se escribe como se dice), grafías no batua (`grafias_equivalentes.tsv`), coherencia entre tokens y frase, vocabulario presentado en esa lección o antes, y corrector (cada respuesta incorrecta prevista se corrige como `wrong` con su explicación).
3. **Panel.** Cada ítem que pasa lo revisan Opus, Sonnet y Haiku por separado, en sesiones nuevas que no vieron la generación. Antes, Sonnet hace una retrotracción ciega al castellano, sin ver la traducción del ítem. Se aprueba solo con consenso: los tres aprueban y nadie señala un error. Las sugerencias no bloquean. Fable no se usa, por coste.
4. **Regeneración y descarte.** Lo rechazado se regenera con sus motivos hasta 2 veces. Lo que sigue fallando se descarta, en cascada: si cae una palabra, caen las frases que la usan.
5. **Reglas de lección** con los ítems aprobados: entre 3 y 4 frases, entre 1 y 7 palabras nuevas que aparecen en sus frases, repaso de lecciones anteriores y entre 3 y 5 minutos estimados.
6. **Audio** según el ADR 0004 y **compilación** del paquete en `dist/`.

`npm run verify` ejecuta el pipeline sin cambiar `content/`: cualquier ítem rechazado hace fallar la verificación. También pasa un lote de 20 ítems con errores puestos a propósito (`pipeline/src/adversarial.ts`), y cada uno tiene que quedar rechazado por la comprobación que corresponde a su error.

El panel es de una sola familia de modelos (Claude) por decisión del responsable. Pueden compartir errores en euskera. Lo compensan las comprobaciones deterministas, la retrotraducción ciega y el filtro de audio con dos jueces ASR que no son de Anthropic.
