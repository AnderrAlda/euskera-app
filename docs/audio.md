# Audio del curso (fase 6 del pipeline)

Cómo se genera, se filtra y se guarda el audio de las frases. Las decisiones están en el [ADR 0004](adr/0004-voz.md); aquí está cómo se usa.

## Uso

```sh
npm run content:audio            # motor falso: audio de relleno, nunca publicable
```

1. Compila `content/` igual que `content:build`.
2. Por cada frase calcula su clip: `sha256(texto hablado + voz + versión del motor).wav`. El texto hablado es `spoken` o, si no hay, `eu`. La voz sale del personaje que habla: `eu-male-*` usa Antton y el resto Maider. Sin personaje, Maider.
3. Busca el clip en el almacén, con su voz o con la otra. Lo que ya está no se vuelve a generar: la segunda ejecución no sintetiza nada.
4. Lo que falta se sintetiza por lotes y pasa el filtro: señal (`pipeline/src/audio/signal.ts`) y dos jueces con la CER plegada (`cer.ts`). Un intento que falla se regenera con otra semilla, hasta 3, y después con la otra voz. Si ninguna pasa, la orden falla y no escribe `dist/` (los clips que sí pasaron quedan en el almacén).
5. Escribe `dist/<nivel>/<versión>.json` con el manifiesto `audio` dentro (la versión cuenta el audio) y los clips en `dist/audio/<hash>.wav`. El almacén guarda junto a cada clip su informe del filtro (`<hash>.json`).

`content:audio` no cambia el paquete A1 que va dentro de la app (eso sigue siendo `content:build`).

| Variable | Por defecto | Para qué |
|---|---|---|
| `AUDIO_ENGINE` | `falso` | `falso` (motor y jueces falsos) o `contenedor` (StyleTTS2-eu y los jueces reales) |
| `AUDIO_STORE` | `.audio-store/` | Carpeta del almacén local (ignorada por git) |
| `AUDIO_SYNTH_IMAGE`, `AUDIO_JUDGES_IMAGE` | — | Imágenes de `evidencia/voz/Dockerfile` y `Dockerfile.jueces` (solo con `contenedor`) |

## Qué no es publicable todavía

El manifiesto lleva `placeholder`, `pending` y `publishable`. `content:publish` rechaza un paquete cuyo audio no es publicable, antes de subir nada:

- **Audio de relleno.** El motor falso marca `placeholder: true`. Sirve para que la app y el contenido avancen sin el motor real.
- **Predictor de calidad.** `pending: ["calidad"]` hasta calibrar SQUIM-MOS en [#2](https://github.com/AnderrAlda/euskera-app/issues/2).

## Motor real

La síntesis y los jueces corren en contenedores con `--network none`, sistema de archivos de solo lectura, sin capacidades y con `/work` como única carpeta escribible (`pipeline/src/audio/container.ts`). Corren con el usuario del host, para poder usar `/work` sin capacidades. Las imágenes se construyen con red y no se construyen sin revisiones fijadas (`--build-arg`, ver la cabecera de cada Dockerfile). La versión del motor que entra en el hash es el id de la imagen de síntesis: otra imagen regenera todo.

```sh
docker build -t euskera-voz-sintesis -f evidencia/voz/Dockerfile --build-arg STYLETTS2_EU_COMMIT=<sha> \
  --build-arg HF_REVISION=<sha> --build-arg STYLETTS2_COMMIT=<sha> evidencia/voz
docker build -t euskera-voz-jueces -f evidencia/voz/Dockerfile.jueces --build-arg WHISPER_REVISION=<sha> \
  --build-arg WAV2VEC2_REVISION=<sha> evidencia/voz
AUDIO_ENGINE=contenedor AUDIO_SYNTH_IMAGE=euskera-voz-sintesis AUDIO_JUDGES_IMAGE=euskera-voz-jueces npm run content:audio
```

No se ha probado en el servidor de desarrollo: los modelos no caben en su memoria. Se prueba en la VM del job de contenido.

## Lo que falta del operador

Generar a escala necesita una VM desechable en la UE (Hetzner Cloud) y un almacén S3 compatible en la UE. Los secretos de GitHub Actions que hay que crear, con estos nombres:

| Secreto | Qué es |
|---|---|
| `HCLOUD_TOKEN` | Token de API de un proyecto de Hetzner Cloud solo para este job (lectura y escritura) |
| `HCLOUD_LOCATION` | Ubicación de la VM en la UE, p. ej. `fsn1`, `nbg1` o `hel1` |
| `AUDIO_S3_ENDPOINT` | URL del almacén S3 compatible, p. ej. `https://fsn1.your-objectstorage.com` |
| `AUDIO_S3_REGION` | Región del bucket |
| `AUDIO_S3_BUCKET` | Bucket del audio direccionado por hash (privado; la app recibe el audio por la CDN de paquetes) |
| `AUDIO_S3_ACCESS_KEY_ID`, `AUDIO_S3_SECRET_ACCESS_KEY` | Credenciales con acceso solo a ese bucket |

Con eso se añaden el almacén S3 (otra implementación de `AudioStore`) y el job que crea la VM, corre `content:audio` con `AUDIO_ENGINE=contenedor` y la destruye.

## Grafías equivalentes

`evidencia/voz/grafias_equivalentes.tsv`: patrón de palabra, forma batua y motivo fonético. `content:audio` se niega a correr si una fila cambia alguna palabra de las frases del contenido.
