# 0006. Reconocimiento de voz: wav2vec2 CTC en int8 en el dispositivo y veredicto contrastivo

- **Estado:** aceptado.
  - Comprobado con lecturas sintéticas con acento castellano (evidencia en `evidencia/habla/`).
  - Pendiente con su funcionalidad (P32): comprobar el veredicto con voz real en el iPhone, y medir la latencia y la memoria del modelo int8 en el dispositivo.
- **Fecha:** 2026-12-06

## Contexto

El ejercicio Hablar (`speak`, y `say_image` con una imagen) pide leer en voz alta una frase en euskera y da un veredicto. Según PRODUCT.md, "evalúa la pronunciación del batua y perdona el acento castellano". El ADR 0004 dejó sin elegir el reconocimiento de voz para este ejercicio.

Tres requisitos condicionan la elección:

- **Perdonar el acento.** Un castellanohablante no distingue la s apical de la laminal y lee la z como θ o como s. Eso no debe suspender el ejercicio.
- **No perdonar la gramática.** El punto débil del hispanohablante son los sufijos de caso y el ergativo (PRODUCT.md). "Nire alaba euskaraz ikasten du" en lugar de "Nire alabak…" es un error que el ejercicio tiene que ver.
- **Sin red y sin enviar la voz.** La app funciona sin red (VISION.md), y la voz del usuario es un dato personal que no hace falta sacar del teléfono.

Es difícil de revertir porque fija el tamaño de la descarga, el motor nativo de la app y la forma del veredicto que consume el ejercicio.

## Decisión

### Modelo

**`stefan-it/wav2vec2-large-xlsr-53-basque` cuantizado a int8, en el dispositivo.** Es el juez 2 del ADR 0004: un wav2vec2 XLSR-53 con CTC y sin modelo de lenguaje, licencia Apache-2.0, pesos en safetensors.

- **La descarga más pequeña con la misma precisión.** En int8 pesa 338 MiB y tarda 0,61 s por frase. Acepta tantas lecturas correctas y rechaza tantos errores como los otros candidatos (medido, tabla abajo).
- **Int8 en las capas lineales.** Los pesos bajan de 1,2 GB a 338 MiB, y la precisión no cambia (medido).
- **CTC sin modelo de lenguaje.** Transcribe lo que suena, no la frase más probable. Un decodificador con modelo de lenguaje tiende a completar la forma gramatical, como el ergativo que falta (inferido de la arquitectura; las lecturas de esta prueba no lo separan, ver abajo).
- **Descarga aparte.** El modelo no va en el binario. Se descarga la primera vez que el usuario llega a un ejercicio de habla con los ejercicios de habla activados. Hasta que termina la descarga, esos ejercicios se saltan igual que con el ajuste "Desactivar habla".
- **Motor:** ONNX Runtime en la app. El paquete exacto y la exportación a ONNX los fija P32.

### Veredicto

El ejercicio compara la transcripción con la frase objetivo:

1. **CER de habla.** Es la CER plegada del ADR 0004 (sin espacios ni h, b/v unificadas, grafías equivalentes) con dos pliegues más:
   - Las sibilantes que el acento castellano no distingue: z como s y tz como ts. Los ejercicios de escucha siguen enseñando esas diferencias, y el de habla no las exige.
   - Una letra repetida cuenta como una, salvo rr. En habla seguida, "Nik kafe" suena "nikafe". La rr se mantiene porque distingue palabras ("ere" y "erre").
2. **Umbral de 0,20.** Por encima, la lectura no se acepta.
3. **Contraste con los errores típicos.** La transcripción se compara también con las variantes de la frase que tienen un error típico de aprendiz (falta el ergativo, otro caso, otro auxiliar). Si queda estrictamente más cerca de una variante que de la frase objetivo, no se acepta, y el ejercicio muestra la explicación de ese error. Las variantes salen de los patrones del corrector (P03), así que un patrón nuevo mejora a la vez el corrector escrito y el de habla.
4. **Un empate se acepta.** Un empate significa que el audio no distingue las dos frases. Por ejemplo, "Nik kafe" y "Ni kafe" suenan igual. Un error que suena igual que la frase correcta no se puede evaluar hablando, así que el ejercicio no lo castiga. Ese error se practica por escrito.

Por qué contraste y no un umbral más estricto: en una frase larga, un sufijo que falta cambia un carácter, igual que el ruido del acento. Ningún umbral separa las dos cosas (tabla abajo). El contraste no mira cuánto cambia el error, sino hacia qué frase se parece lo que se oyó.

## Pruebas realizadas

Los archivos y el comando para reejecutar están en `evidencia/habla/` y en la sección `habla/` de `evidencia/README.md`.

**Lecturas.** No hay grabaciones de personas. Dos voces de Piper en español (davefx, hombre, y sharvard, mujer) leen las 30 frases de `evidencia/voz/corpus.txt` con dos grados de acento:

- **Acento fuerte:** el fonetizador de español lee la ortografía vasca (z como θ, j como jota).
- **Acento suave:** el fonetizador de euskera da los fonemas, pero sin distinguir la s apical de la laminal.

Además, leen 12 frases con un error de aprendiz (`casi.tsv`). En total son 120 lecturas correctas y 48 con error.

**Máquina.** Servidor Linux x86_64 con 2 núcleos, compartido con otro proceso. Todos los candidatos corren en CPU con 2 hilos. La latencia es por frase (de 1 a 4 s de audio), sin contar la carga.

| Candidato | Dónde correría | Tamaño | Latencia p50 | Memoria máxima | Correctas aceptadas (suave / fuerte) | Errores rechazados |
|---|---|---|---|---|---|---|
| Juez 1: `itzune/faster-whisper-large-v3-turbo-eu-cv22.0-int8` (CTranslate2) | servidor | 788 MB | 16,98 s | 1,2 GiB | 56 / 51 de 60 | 44 de 44 |
| Juez 2: `stefan-it/wav2vec2-large-xlsr-53-basque` (fp32) | servidor | 1,2 GB | 0,93 s | 1,8 GiB | 58 / 55 de 60 | 44 de 44 |
| **Juez 2 en int8** | **dispositivo** | **338 MiB** | **0,61 s** | 2,6 GiB (1) | **57 / 55 de 60** | **44 de 44** |
| `xezpeleta/whisper-small-eu` (ggml, whisper.cpp) | dispositivo | 466 MB | 10,32 s | 0,7 GiB | 56 / 58 de 60 | 44 de 44 |
| `xezpeleta/parakeet-tdt-0.6b-v3-basque-onnx-asr` (codificador int8) | dispositivo | 692 MB | 0,44 s | 1,4 GiB | 55 / 55 de 60 | 44 de 44 |

Todas las cifras son medidas, con el veredicto de esta decisión (umbral 0,20 y contraste). Los errores rechazados son 44 de 44 porque, de las 48 lecturas con error, 4 son "Ni kafe bat nahi dut", que suena igual que la frase correcta y empata en los cinco candidatos. (1) La medida carga primero el modelo en fp32 y luego lo cuantiza. Un modelo exportado ya en int8 no pasa por fp32 en memoria. La memoria en el dispositivo se mide en P32.

**Ningún umbral sin contraste sirve.** Con el juez 2 en int8:

| Regla | Correctas aceptadas (suave / fuerte) | Errores rechazados |
|---|---|---|
| CER de habla = 0 | 18 / 15 de 60 | 44 de 44 |
| CER de habla ≤ 0,10 | 48 / 41 de 60 | 27 de 44 |
| CER de habla ≤ 0,20 | 57 / 55 de 60 | 10 de 44 |
| CER de habla ≤ 0,20 y contraste | 57 / 55 de 60 | 44 de 44 |

**Qué rechaza el juez 2 en int8 entre las lecturas correctas.** Son 8 de 120, y 7 son de la voz davefx. En 5, la palabra que falla es "gaur" ("por mendira noa", "pop diboko melkatuan daude"). Las otras 3 son frases cortas con el principio cambiado ("kaik sozen moduz"). Parecen fallos de la voz sintética española con secuencias que no conoce, además del acento (inferido). Con voz real, la cifra puede ser mejor o peor. Por eso queda pendiente comprobarla en el iPhone.

**Por qué no Whisper ni Parakeet.** Aciertan lo mismo, así que decide el resto:

- Whisper small tarda 10 s por frase en esta CPU, 17 veces más que el juez 2 en int8, y a veces añade palabras que no se dijeron ("Oh, bai, bihar mendira goaz").
- Parakeet es el más rápido, pero pesa el doble y devuelve una transcripción vacía con "Hemen duzu" en 2 de 4 lecturas. Las frases cortas son las más comunes en el ejercicio de habla.

## Alternativas

- **Juez 2 en un servidor.** Mismo veredicto y sin descarga de 338 MiB, pero necesita red y saca la voz del teléfono. Descartado por los requisitos de la visión.
- **Juez 1 en un servidor.** Tarda 17 s por frase en CPU y tiene decodificador. Descartado.
- **Whisper small en el dispositivo, con whisper.cpp.** Acepta algo más de lecturas correctas con acento fuerte (58 de 60), pero es 17 veces más lento. Es el candidato de reserva si el juez 2 falla con voz real.
- **Parakeet TDT en el dispositivo.** Es el más rápido, pero pesa el doble y pierde frases cortas enteras. Descartado.
- **Speech de Apple, el reconocimiento de Android y Google Cloud Speech-to-Text (`eu-ES`).** No medidos. Los de la plataforma no tienen la misma cobertura de euskera en iOS y Android, y Google Cloud necesita red, una cuenta de pago y enviar la voz. Si la comprobación con voz real falla, son los siguientes candidatos.
- **`HiTZ/whisper-*-eu`.** Solo publican pesos en pickle (`pytorch_model.bin`). Descartados sin medir por la misma regla que el ADR 0004.
- **Puntuar la pronunciación fonema a fonema (GOP) con el CTC.** Daría una nota por sonido, pero hay que calibrarla y no hace falta para aceptar o rechazar una frase. Se puede añadir más tarde sobre el mismo modelo.

## Consecuencias

- P32 exporta el modelo a ONNX int8, lo integra con ONNX Runtime y mide en el iPhone la latencia, la memoria y el veredicto con voz real. Si con voz real el veredicto acepta menos del 80 % de las lecturas correctas, este ADR se reabre.
- El veredicto necesita las variantes con error de cada frase. El corrector (P03) las genera a partir de sus patrones, así que el ejercicio de habla depende del corrector. Una variante que, con el pliegue de habla, es igual que la frase objetivo no se usa: ese error no se oye.
- Las lecturas de esta prueba no separan a un decodificador con modelo de lenguaje de un CTC, porque el único caso de ergativo ambiguo es un homófono. La comprobación con voz real de P32 incluye una frase con el ergativo omitido que no sea homófona.
- La primera vez que el usuario llega a un ejercicio de habla, la app descarga 338 MiB. Los ajustes muestran el tamaño y permiten borrar el modelo.
- La voz del usuario no sale del teléfono, así que no hace falta pedir consentimiento para enviarla.
