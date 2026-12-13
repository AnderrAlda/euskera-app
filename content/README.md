# Contenido

El contenido vive en `content/<nivel>/<unidad>/*.yaml`, con el nivel MCER como carpeta (`A1`, `A2`, `B1` o `B2`).
Cada archivo YAML lleva una parte del paquete (personajes, palabras, frases, unidades...) y todos los de un nivel se juntan en un solo paquete.
Las referencias entre ids solo se resuelven dentro del mismo nivel.

`npm run content:build` comprueba el esquema, las referencias, las reglas pedagógicas y lingüísticas y el corrector, y escribe un paquete versionado por nivel en `dist/`.
Se para en la primera fase que falla y muestra el archivo y la ruta de cada error.

## Elenco (`content/characters/`)

`content/characters/` no es un nivel: guarda los personajes recurrentes (`characters:`) y entran en el paquete de todos los niveles.
Cada personaje es adulto (`age` ≥ 18) y lleva oficio (`job`), dónde vive (`home`), una biografía corta (`bio`), cómo habla (`speech`) y su voz (`voice`).
Un `speaker` o `character` que no está en el elenco ni en su nivel hace fallar la compilación.
El tono y lo que no se escribe están en [docs/contenido.md](../docs/contenido.md).

## Ilustraciones (`content/images/`)

`content/images/` no es un nivel: guarda una ilustración por archivo, `<id>.svg`, y el nombre del archivo es el id que usan `image` (palabras) y `background` (escenas).
Cada paquete lleva dentro solo las ilustraciones que usan sus palabras y escenas.
La compilación falla si una palabra o escena apunta a una imagen que no existe, si una opción de `choose_image` o la palabra de `say_image` no tiene `image`, o si un SVG se sale del subconjunto permitido.
El estilo y el subconjunto de SVG están en [docs/contenido.md](../docs/contenido.md#ilustraciones).

## Reglas lingüísticas (`content/rules/`)

`content/rules/` no es un nivel: guarda las reglas del validador como datos.

- `ortografia.yaml`: palabras batua correctas que el diccionario no conoce (`allow`), cada una con su motivo.
- `validador.yaml`: expresiones que no pueden aparecer en el texto de una frase (`on: eu`) o en el que se sintetiza (`on: audio`).
  Las que salen de reportes de usuarios siguen [docs/reportes.md](../docs/reportes.md).
  Cada regla lleva `triggers`, casos que debe detener, y opcionalmente `passes`, casos que debe dejar pasar. Si una regla no detiene sus casos, la compilación falla.

Todo el texto de las frases lleva audio. Si una frase necesita cifras o siglas, escríbelas en `eu` y da en `spoken` la forma hablada con letras.
Los tokens de una frase repiten sus palabras en orden, sin puntuación.
