# Marca: tres propuestas

**Elegida: Urrats** (operador, 2026-12-13, #18). La app la aplica desde P11: `ui/tokens.ts`, `ui/nombres.ts`, `ui/Mascota.tsx`, la tipografía (`ui/fonts.ts`) y el icono y la pantalla de arranque, que genera `iconos.mjs` a partir de `urrats.svg`. Capturas de la app con la marca: [claro](capturas/app-claro.png) y [oscuro](capturas/app-oscuro.png).

Tres propuestas de nombre, mascota, paleta, tipografía y nombres de mecánicas, todas con raíz vasca. El operador elige una en P11 (#18), o pide cambios a una de ellas.

Los datos de cada propuesta están en [`propuestas.json`](propuestas.json). Las capturas son la pantalla `/muestra` de la app real con los colores y los nombres de cada propuesta, en claro y en oscuro.

## Urrats ("paso")

La idea es avanzar paso a paso, como en el monte. La mascota es Pottok, una pottoka, el poni salvaje de los montes vascos.

<img src="urrats.svg" width="160" alt="Boceto de Pottok, una pottoka">

| Claro | Oscuro |
| --- | --- |
| <img src="capturas/urrats-claro.png" width="260"> | <img src="capturas/urrats-oscuro.png" width="260"> |

- Tipografía: Atkinson Hyperlegible Next (SIL Open Font License 1.1).
- Paleta: azul pizarra sobre papel crudo.
- Mecánicas: XP = Urratsak (pasos), racha = Bidea (el camino), protector = Aterkia (el paraguas), vidas = Arnasak (alientos), moneda = Txanponak (monedas), cofre = Motxila (la mochila), liga = Gailurra (la cumbre).

## Trikua ("el erizo")

Un erizo pequeño y testarudo que guarda lo aprendido entre las púas. La mascota es Triku, que lleva una castaña.

<img src="trikua.svg" width="160" alt="Boceto de Triku, un erizo con una castaña">

| Claro | Oscuro |
| --- | --- |
| <img src="capturas/trikua-claro.png" width="260"> | <img src="capturas/trikua-oscuro.png" width="260"> |

- Tipografía: Bricolage Grotesque (SIL Open Font License 1.1).
- Paleta: teja y castaño sobre crema.
- Mecánicas: XP = Ezkurrak (bellotas), racha = Katea (la cadena), protector = Arantzak (las púas), vidas = Sagarrak (manzanas), moneda = Gaztainak (castañas), cofre = Saskia (la cesta), liga = Auzoa (el barrio).

## Mataza ("madeja")

Aprender una lengua es tirar de un hilo. La mascota es Beltxi, una oveja latxa de cara negra con una madeja de lana.

<img src="mataza.svg" width="160" alt="Boceto de Beltxi, una oveja latxa con una madeja">

| Claro | Oscuro |
| --- | --- |
| <img src="capturas/mataza-claro.png" width="260"> | <img src="capturas/mataza-oscuro.png" width="260"> |

- Tipografía: Lexend (SIL Open Font License 1.1).
- Paleta: ciruela sobre gris cálido.
- Mecánicas: XP = Artilea (la lana), racha = Haria (el hilo), protector = Adabakia (el remiendo), vidas = Orratzak (agujas), moneda = Zintzarriak (cencerros), cofre = Zakua (el saco), liga = Larrea (el pasto).

## Contraste con "Qué NO puede parecer"

Este contraste se hace con la lista de [`VISION.md`](../VISION.md#qué-no-puede-parecer).

| Regla | Urrats | Trikua | Mataza |
| --- | --- | --- | --- |
| Ni búho ni ave | Poni | Erizo | Oveja |
| Sin el verde de Duolingo | Primario azul `#16506e` | Primario teja `#8c3b12` | Primario ciruela `#5e2457` |
| Ni textos ni nombres de mecánicas de Duolingo | Nombres propios en euskera | Nombres propios en euskera | Nombres propios en euskera |
| Que no parezca "Duolingo con otro color" | Tono sobrio, de monte | Tono cálido, de caserío | Tono artesano, de oficio |
| Sin estereotipos ni caricaturas de lo vasco | Ni txapela ni pelota: un animal autóctono | Animal común, sin atuendo | Raza autóctona, sin atuendo |

El verde solo aparece como color de "correcto" (`success`), y en las tres propuestas es un verde azulado oscuro, lejos del verde lima de Duolingo.

## Búsqueda en las tiendas

Se buscó cada nombre en App Store y Google Play el 2026-12-07.

| Nombre | Resultado |
| --- | --- |
| Urrats | Ninguna app con ese nombre. Lo más cercano es URR, una app de rallies. |
| Trikua | Ninguna app con ese nombre. Hay una app de triatlón llamada **Triku**, el mismo nombre que la mascota. Si se elige Trikua, conviene renombrar a la mascota. |
| Mataza | Ninguna app con ese nombre. Lo más cercano son Mataa y Matas, de compras y de belleza. |

Esta búsqueda no sustituye a una comprobación de marcas registradas (EUIPO y OEPM), que queda para cuando el operador elija.

## Rehacer las capturas

`capturas.mjs` escribe los colores y los nombres de cada propuesta en `apps/mobile/src/ui/tokens.ts` y `nombres.ts`, pasa el test de contraste, exporta la app a web y fotografía `/muestra`. Al terminar, devuelve los dos archivos a su estado de `HEAD`. La tipografía de las otras propuestas no está en la app, así que el script la carga desde Google Fonts solo para la captura.

```sh
node docs/marca/capturas.mjs
```

## Regenerar el icono y la mascota

`iconos.mjs` rasteriza `urrats.svg` con el Chromium de Playwright y escribe en `apps/mobile/assets/images/` el icono, el favicon, la pantalla de arranque, el icono adaptable de Android (fondo, dibujo y monocromo) y `pottok.png`, la mascota de la app.

```sh
node docs/marca/iconos.mjs
```
