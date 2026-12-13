# Guía de estilo del contenido

Cómo se escriben las frases, las historias, las conversaciones y las notas del curso.
Desarrolla lo que piden [VISION.md](VISION.md) («En qué es distinta», «Qué NO puede parecer») y [PRODUCT.md](PRODUCT.md) para quien escribe en `content/`.
El formato de los YAML y lo que comprueba el pipeline están en [content/README.md](../content/README.md).

## El elenco

Los personajes recurrentes viven en `content/characters/elenco.yaml` y valen para todos los niveles.
Una frase solo puede tener como `speaker` a un personaje del elenco (o de su nivel); si no existe, `npm run content:build` falla.

| Personaje | Edad | Oficio | Vive en | Cómo habla |
| --- | --- | --- | --- | --- |
| Ane | 34 | enfermera de urgencias | Donostia | directa, tutea, broma seca |
| Mikel | 41 | técnico de calidad en una cooperativa | Arrasate | pausado, pregunta y escucha |
| Itziar | 58 | profesora de matemáticas; aprendió euskera de adulta | Gasteiz | clara, repite con otras palabras |
| Jon | 26 | repartidor en bici, estudia Enfermería | Bilbao | informal, frases cortas |
| Maddi | 47 | electricista autónoma | Baiona | seca y exacta |
| Xabier | 67 | conductor de autobús jubilado | Iruñea | curioso, pregunta el porqué |
| Nerea | 39 | abogada laboralista | Eibar | precisa y rápida |
| Karim | 31 | programador, llegó de Tánger con doce años | Errenteria | batua cuidado, juegos de palabras |

Reglas para el elenco:

- Todos son adultos (el esquema exige `age` ≥ 18) con un oficio y una vida corrientes de hoy, repartidos por Hegoalde e Iparralde.
- Un personaje nuevo entra en el elenco solo si va a aparecer en más de una unidad; si no, sobra.
- Cada uno mantiene su forma de hablar en todo el curso. `speech` describe el registro y el carácter, no un dialecto: el texto de las frases es siempre batua.
- Lo que se cuenta de ellos no se contradice entre unidades. Si una historia cambia algo de su vida, se actualiza `bio`.

## Tono

- Para adultos: trabajo, vecinos, hijos, cuadrilla, recados, médico, ayuntamiento. Nada de frases de libro escolar ni de manual de turista.
- Cercano y con humor. El humor sale de situaciones reconocibles (el grupo de mensajes de la cuadrilla, el ticket de aparcamiento, la lluvia de agosto), nunca de reírse de alguien por cómo es.
- Las frases suenan a algo que una persona diría de verdad en Euskal Herria. Si nadie la diría, se reescribe aunque sea gramaticalmente correcta.
- Las traducciones y las notas van en castellano neutro, tuteando al usuario, sin diminutivos ni exclamaciones de ánimo vacías.

## Lo vasco, sin caricatura

- Sí: el txoko, el monte, las fiestas del pueblo, el mercado, la pelota, la cuadrilla, la ikastola, el euskaltegi, la cooperativa; como parte de la vida diaria, no como decorado.
- No: boinas, aizkolaris y harrijasotzailes como chiste, «el vasco bruto y comilón», apellidos como broma, rivalidades entre territorios como gracia.
- Euskal Herria es diversa: gente que llegó de fuera, euskaldunberris, pueblos y ciudades. El elenco lo refleja y el contenido también.

## Ilustraciones

Las ilustraciones de `choose_image`, `say_image`, las tarjetas y las escenas son propias y siguen la marca Urrats ([docs/marca](marca/README.md)): el mismo trazo que Pottok.

- Dibujo plano de formas sencillas, sin degradados, sombras, texto ni letras: una palabra, un objeto o un lugar reconocible a 96 px.
- Contorno `#1c1b19` de 3 unidades con uniones y puntas redondeadas, en un lienzo cuadrado `viewBox="0 0 120 120"`.
- Paleta de tierra y monte: crema `#fffdf9`, piedra `#ddd5c6`, madera `#6b4a33` y `#8a5a3c`, teja `#a4502a` y `#8c3b12`, musgo `#5d7a5a` y `#8a9a7b`, y el azul de la marca `#16506e` como acento. Nada del verde de Duolingo.
- Objetos y lugares de la vida diaria vasca como son: el caserío (`img_etxe`), el monte con su buzón de cumbre (`img_mendi`), el café, el pan, la cuadrilla. Las personas, sin rasgos de caricatura y con tonos de piel variados.
- Lo mismo que en el texto: ni txapelas ni aizkolaris como chiste, ni marcas ni bares reales.

El pipeline solo acepta un SVG de formas: `svg`, `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline` y `polygon`, con atributos de geometría, relleno, trazo, opacidad y `transform`. Los valores van entre comillas dobles. Sin texto, comentarios, imágenes enlazadas, estilos, scripts, `url(...)`, DOCTYPE, declaración `<?xml?>` ni entidades, y como mucho 8 KiB por archivo (`packages/schema/src/svg.ts`). El esquema `Pack` aplica la misma comprobación a los paquetes que llegan por red, y la app los pinta con `react-native-svg`.

Un vistazo al lote: [`marca/capturas/ilustraciones.png`](marca/capturas/ilustraciones.png).

## Lo que no se escribe

- Política partidista, terrorismo y violencia, religión como tema, sexo explícito, drogas presentadas como gracia.
- Bromas sobre el cuerpo, el origen, el género, la orientación o la edad de nadie.
- Marcas comerciales, personas reales con nombre y apellidos, y bares o comercios reales.
- Texto copiado de otros cursos o apps de idiomas (VISION, «Qué NO puede parecer»).
- Dialecto en el texto de las frases: el curso enseña batua. Una variante solo aparece en una nota cultural y explicada.

## Notas culturales

- Breves (una o dos frases) y solo cuando una expresión lo pide (`note` en la frase).
- Explican, no venden: «Un zurito es un vaso pequeño de cerveza», no «¡el típico zurito vasco!».
