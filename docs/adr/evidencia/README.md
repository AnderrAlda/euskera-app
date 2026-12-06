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
| `roundtrip.py` | Transcribe los clips con un juez ASR, mide la CER plegada y hace las comprobaciones de señal. |
| `medida.py`, `grafias_equivalentes.tsv` | Normalización, plegado y grafías equivalentes, compartidos por `roundtrip.py` y `veredicto.py`. |
| `veredicto.py` | Combina dos jueces: el clip pasa si ambos dan CER de 0,05 o menos y al menos uno da 0. |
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

### 3. Filtro automático con dos jueces

Hay dos jueces que no son de HiTZ y tienen arquitecturas distintas: un Whisper ajustado a euskera en CTranslate2 int8 (unos 6 s por clip en un Mac de 8 GB) y un wav2vec2 CTC en safetensors (menos de 1 s por clip). Necesitan `ffmpeg` y este entorno:

```sh
python3 -m venv /tmp/asr && /tmp/asr/bin/pip install faster-whisper transformers torch
J1=ct2:itzune/faster-whisper-large-v3-turbo-eu-cv22.0-int8@515327f4f03e7d5b36156259a9d6911def6a84ac
J2=hf:stefan-it/wav2vec2-large-xlsr-53-basque
for v in antton maider; do
  /tmp/asr/bin/python roundtrip.py out/styletts2-$v $J1
  /tmp/asr/bin/python roundtrip.py out/styletts2-$v $J2
  python3 veredicto.py out/styletts2-$v \
    roundtrip-faster-whisper-large-v3-turbo-eu-cv22.0-int8_515327f4f03e7d5b36156259a9d6911def6a84ac.json \
    roundtrip-wav2vec2-large-xlsr-53-basque.json
done
```

`roundtrip.py` imprime una línea por clip y escribe `roundtrip-<modelo>.json` en la carpeta de los clips. Comprueba la señal: sin saturación, sin silencio inicial de más de 0,8 s ni final de más de 1,2 s, RMS por encima de -35 dB y entre 8 y 20 caracteres por segundo.

`veredicto.py` recalcula la CER de los dos JSON con la tabla de grafías actual, sin volver a transcribir. La CER plegada quita espacios y h, unifica b/v y aplica `grafias_equivalentes.tsv`.

Para probar que el filtro rechaza errores, `CORPUS=<archivo>` cambia las referencias: con audio correcto y una referencia que difiere en un sufijo, ningún clip debe pasar.

Las referencias deben estar en forma hablada. `corpus.txt` ya lo está.

Resultado con StyleTTS2-eu: Antton 29 de 30 y Maider 29 de 30.

### 4. Escucha a ciegas para elegir proveedor

```sh
python3 blind.py out/styletts2-antton out/styletts2-maider
```

El script copia las mismas 10 frases de cada opción a `escucha/` con una letra anónima. La correspondencia entre letra y opción queda en `escucha_clave.json`, que no se abre hasta decidir.

## habla/ (ADR 0006)

Mide los candidatos de reconocimiento de voz para los ejercicios de habla sobre las 30 frases de `voz/corpus.txt` leídas con acento castellano. No hay grabaciones de personas: dos voces de Piper en español (davefx, hombre, y sharvard, mujer) leen el euskera con dos grados de acento.

- **fuerte:** el fonetizador de español lee la ortografía vasca (z como θ, j como jota).
- **suave:** el fonetizador de euskera da los fonemas, sin distinguir la s apical de la laminal.

Cada voz y cada acento leen además las 12 frases de `casi.tsv`, cada una con un error de aprendiz (falta el ergativo, otro caso, otro auxiliar). El ejercicio debe aceptar las lecturas correctas y rechazar estas.

| Archivo | Qué hace |
|---|---|
| `casi.tsv` | Las 12 lecturas con un error, con la frase del corpus a la que corresponden. |
| `sintetiza.py` | Genera las 168 lecturas en `out/` y su lista en `out/clips.json`. |
| `mide.py` | Transcribe todas las lecturas con un candidato y anota el tiempo de cada una. |
| `tabla.py` | Calcula la CER de habla, cuántas correctas acepta y cuántas casi rechaza cada candidato con cada umbral, y la latencia. |
| `run.sh` | Ejecuta todo lo anterior. |

```sh
cd docs/adr/evidencia/habla
./run.sh                       # todos los candidatos
./run.sh whisper_small_ggml    # solo uno
```

`run.sh` necesita `uv` y red la primera vez. Crea el entorno de Python y descarga las voces en `/tmp/euskera-app-habla` (se cambia con `ENTORNO=`). Los modelos van a la caché de Hugging Face, unos 3 GB. Ninguno carga pickle. No repite lo que ya está en `out/`: para medir de nuevo, borra `out/`.

En una máquina de 2 núcleos, el juez 1 tarda casi una hora en las 168 lecturas. Los otros tres tardan minutos.
