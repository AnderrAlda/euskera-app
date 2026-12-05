# Evidencia de los ADR

Esta carpeta guarda las pruebas desechables que respaldan los ADR. No es código de producción: no tiene tests, no sigue el estilo del proyecto y no se importa desde la app. Cada carpeta se ejecuta por separado.

Requisitos generales: Node 24 o posterior (ejecuta TypeScript sin compilar) y Python 3.

## formato/ (ADR 0003)

Comprueba que el formato del contenido cubre cada fila de contenido de `docs/PRODUCT.md`, que el corrector da el veredicto esperado y que el esquema rechaza contenido ilegal.

```sh
cd docs/adr/evidencia/formato
npm ci
node coverage.ts   # lee ../../../PRODUCT.md; acepta otra ruta como primer argumento
node neg.ts
```

Resultado esperado:

- `coverage.ts` acaba con `TODO CUBIERTO` y sale con código 0. Lista 38 filas como contenido, 12 como derivadas o de ejecución y 9 casos del corrector con `ok`.
- `neg.ts` imprime `rechaza` en las 5 mutaciones.

Si se añade una fila de contenido a PRODUCT.md, `coverage.ts` falla con `SIN CUBRIR` hasta que se añada al mapa.

## estado/ (ADR 0005)

Comprueba que el registro de eventos converge con duplicados y en cualquier orden. También reproduce el saldo negativo con gastos simultáneos sin red y su corrección.

```sh
cd docs/adr/evidencia/estado
node proto.ts
```

Resultado esperado: la línea 1 dice `true`, la línea 2 da racha 1 y luego 5, la línea 3 muestra `-50` y la línea 4 muestra `voided":["xp_boost"]` y `true`.

## voz/ (ADR 0004)

| Archivo | Qué hace |
|---|---|
| `corpus.txt` | Las 30 frases de prueba, en forma escrita. |
| `phon.py` | Fonetiza el corpus con el Space público de Aholab y escribe `phonemes_raw.json`. Ya está ejecutado: no hace falta repetirlo. |
| `Dockerfile`, `synth.py`, `run_styletts2.sh` | Sintetizan el corpus con HiTZ StyleTTS2-eu dentro de un contenedor aislado. |
| `google_tts.py` | Sintetiza el corpus con Google Cloud TTS. |
| `roundtrip.py` | El filtro automático por clip: round-trip con Whisper y comprobaciones de señal. |
| `blind.py` | Prepara la escucha a ciegas para elegir proveedor. |

Los audios se escriben en `voz/out/` y la escucha en `voz/escucha/`. Ninguno de los dos se versiona.

### 1. StyleTTS2-eu en un contenedor aislado

Los pesos de HiTZ solo existen en formato pickle (`.pth`, `.t7`) y el código los carga con `weights_only=False`. Cargarlos ejecuta código que no hemos revisado. Por eso no se cargan en la máquina de desarrollo.

`run_styletts2.sh` hace esto:

1. Construye una imagen `linux/amd64` con red. Descarga el código en el commit `a1ac47f` y los pesos en la revisión `256069af`. En este paso no se deserializa nada.
2. Ejecuta la síntesis así:
   - sin red (`--network none`);
   - con el sistema de archivos de solo lectura y sin capacidades de Linux;
   - con un usuario sin privilegios y límites de memoria y procesos;
   - con una sola carpeta escribible, `voz/out`.
3. Borra la imagen y la caché de construcción.

```sh
cd docs/adr/evidencia/voz
./run_styletts2.sh   # Docker Desktop o equivalente; en Apple Silicon corre emulado y tarda más
```

Para más aislamiento, ejecuta el mismo script en una máquina virtual desechable en vez de en Docker local.

Resultado: `out/styletts2-antton/00.wav` … `29.wav` y lo mismo para `maider`.

### 2. Google Cloud TTS

```sh
cd docs/adr/evidencia/voz
GOOGLE_TTS_API_KEY=… python3 google_tts.py              # eu-ES-Standard-B
```

La clave solo se lee de la variable de entorno. El script no la escribe en ningún archivo. El corpus tiene 950 caracteres, y el script imprime el total facturable.

### 3. Filtro automático

El juez es un Whisper ajustado a euskera, en formato CTranslate2 int8. Cabe en un Mac de 8 GB y tarda unos 6 s por clip. Necesita `ffmpeg` y un entorno con `faster-whisper`:

```sh
python3 -m venv /tmp/asr && /tmp/asr/bin/pip install faster-whisper
J=ct2:itzune/faster-whisper-large-v3-turbo-eu-cv22.0-int8@515327f4f03e7d5b36156259a9d6911def6a84ac
/tmp/asr/bin/python roundtrip.py out/styletts2-antton $J
/tmp/asr/bin/python roundtrip.py out/styletts2-maider $J
```

`roundtrip.py` también acepta un archivo ggml de whisper.cpp (Whisper genérico) o `hf:HiTZ/whisper-large-v3-eu`, que necesita unos 6 GB de RAM libres. El Whisper genérico confunde s y z, así que no sirve como juez (ver ADR 0004).

Cada ejecución imprime una línea por clip y un resumen JSON. Además escribe `roundtrip-<modelo>.json` en la carpeta de los clips. Un clip pasa si cumple todo esto:

- CER plegada de 0,05 o menos: sin espacios, b/v unificadas y sin h;
- sin saturación;
- sin silencio inicial de más de 0,8 s ni final de más de 1,2 s;
- volumen RMS por encima de -35 dB;
- entre 8 y 20 caracteres por segundo hablado.

Las referencias deben estar en forma hablada. `corpus.txt` ya lo está, porque no tiene cifras ni siglas.

Resultado con StyleTTS2-eu: Antton pasa 28 de 30 y Maider 29 de 30.

### 4. Escucha a ciegas para elegir proveedor

```sh
python3 blind.py out/styletts2-antton out/styletts2-maider
```

El script copia las mismas 10 frases de cada opción a `escucha/` con una letra anónima. La correspondencia entre letra y opción queda en `escucha_clave.json`, que no se abre hasta decidir.
