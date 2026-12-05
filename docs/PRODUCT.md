# Producto

Inventario de funcionalidades de la app. Parte de todo lo que Duolingo ofrece hoy
(diciembre de 2026) en su app de idiomas y lo adapta a `docs/VISION.md`.
La app está terminada cuando cada fila de este documento está hecha y verificada.

Cada fila tiene tres partes:

- **Funcionalidad**: nombre de trabajo, descriptivo y genérico.
- **Qué es**: una línea sobre lo que hace.
- **Qué la hace nuestra**: la decisión que la separa de Duolingo y la ata a la visión.

## Reglas que se aplican a todas las filas

- Los nombres de esta tabla son nombres de trabajo. Cada mecánica visible recibe
  un nombre propio con raíz vasca, elegido entre 3 propuestas. Ningún nombre,
  texto ni pantalla sale de Duolingo.
- Todo el contenido en euskera es batua según Euskaltzaindia y pasa el pipeline
  de verificación sin excepciones.
- La interfaz y las explicaciones van en castellano, con tono adulto, cercano y
  con humor. Nada infantil y nada de caricaturas de lo vasco.
- Cada pantalla funciona con lector de pantalla, tamaño de letra del sistema y
  modo oscuro.

## 1. Primeros pasos

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Bienvenida con la mascota | Primera pantalla que presenta la app y su personaje. | La mascota es propia, de raíz vasca y no es un ave; se elige entre 3 propuestas. |
| Motivo para aprender | El usuario elige por qué aprende. | Los motivos son los de la visión: trabajo y oposiciones, familia, vivir en Euskal Herria, identidad y cultura. |
| Meta diaria | El usuario elige cuántos minutos al día quiere dedicar. | Las opciones van de 5 a 15 minutos, pensadas para adultos con poco tiempo. |
| Nivel declarado | El usuario dice si empieza de cero o ya sabe algo. | Incluye "lo aprendí y lo he olvidado", el caso de quien retoma el euskera. |
| Prueba de nivel | Test adaptativo que coloca al usuario en el punto correcto del camino. | Resultado expresado en MCER (A1 a B2), la escala que usan los perfiles lingüísticos. |
| Primera lección antes del registro | El usuario hace una lección completa sin crear cuenta. | La primera lección ya es una situación vasca real, por ejemplo pedir en el bar del pueblo. |
| Permiso de notificaciones | Se pide permiso tras explicar para qué sirve. | El texto explica el beneficio en tono adulto, sin chantaje emocional. |
| Hora del recordatorio | El usuario elige cuándo recibir el aviso diario. | Sugiere momentos de adulto: café, transporte, después de cenar. |

## 2. Camino de aprendizaje

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Camino de unidades | Secuencia lineal de unidades y lecciones que el usuario recorre. | Cada unidad es una situación de la vida en Euskal Herria: la cuadrilla, el mercado, el monte, las fiestas, el txoko, la pelota. |
| Secciones por nivel | Las unidades se agrupan en tramos de dificultad. | Los tramos se corresponden con A1, A2, B1 y B2 y lo dicen claramente. |
| Lección corta | Bloque de ejercicios de 3 a 5 minutos. | Como máximo 5 a 7 palabras nuevas por lección, y siempre repasa las anteriores. |
| Guía de la unidad | Resumen de vocabulario, frases clave y gramática de la unidad. | Gramática en castellano para lo que choca: ergativo, orden de la frase, verbos auxiliares, declinación. |
| Nota cultural | Explicación breve cuando una expresión lo pide. | Contexto real (por qué se dice "aupa", qué es un txoko), sin folclore de postal. |
| Punto de control | Repaso que cierra un tramo del camino. | Mezcla el contenido del tramo en una situación vasca completa. |
| Saltar adelante | Prueba para desbloquear unidades que el usuario ya domina. | Pensado para quien retoma: no le obliga a repetir lo que ya sabe. |
| Lección de maestría | Versión más difícil de una unidad, sin ayudas. | Útil como preparación para examen de perfil lingüístico. |
| Repaso de unidad | Lección de repaso de una unidad ya completada. | Recupera las frases de esa unidad que el usuario más ha fallado. |
| Recompensas en el camino | Cofres o premios colocados entre lecciones. | Diseño y nombre propios con raíz vasca. |
| Personajes recurrentes | Elenco que aparece en ejercicios e historias. | Personajes adultos que viven en Euskal Herria, con oficios y vidas reales, sin estereotipos. |

## 3. Ejercicios

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Traducir al euskera | El usuario escribe o construye la frase en euskera. | Acepta todas las variantes correctas en batua, incluido el orden libre de la frase. |
| Traducir al castellano | El usuario traduce una frase en euskera. | Las frases son útiles en la vida real, nunca frases genéricas traducidas. |
| Banco de palabras | El usuario ordena fichas para formar la frase. | Enseña el orden del euskera (verbo al final, elemento focalizado delante del verbo). |
| Elegir la traducción | Elegir la respuesta correcta entre varias. | Los distractores son errores típicos de hispanohablantes, como olvidar el ergativo. |
| Elegir la imagen | Asociar una palabra con su imagen. | Ilustraciones propias de objetos y lugares vascos reales. |
| Emparejar parejas | Unir palabras en euskera con su traducción. | Incluye parejas de caso (etxea / etxean / etxera) cuando la unidad lo trabaja. |
| Completar el hueco | Rellenar la palabra que falta en una frase. | Pensado para sufijos de caso y auxiliares, el punto débil del hispanohablante. |
| Completar el diálogo | Elegir la respuesta adecuada en una conversación. | Conversaciones de la cuadrilla, la tienda, el médico o la escuela de los hijos. |
| Escuchar y escribir | Escribir lo que dice el audio. | Audio claro y natural de hablantes de euskera. |
| Escuchar y elegir | Elegir lo que se ha oído entre opciones parecidas. | Pares que confunden al hispanohablante (z, s, tz, ts, x). |
| Hablar | Leer en voz alta una frase y recibir evaluación. | Evalúa la pronunciación del batua y perdona el acento castellano. |
| Decir la palabra de la imagen | Ver una imagen y decir la palabra, sin opciones. | Vocabulario de la vida diaria vasca. |
| Leer y responder | Leer un texto corto y contestar una pregunta. | Textos reales: un cartel, un aviso del ayuntamiento, un mensaje del grupo de padres. |
| Pistas por palabra | Tocar una palabra para ver su traducción. | Muestra también la forma base y el caso, por ejemplo "mendira = mendi + -ra (a la montaña)". |
| Tolerancia a erratas | Acepta respuestas con fallos menores de escritura y los señala. | Distingue una errata de un error de gramática, que sí cuenta como fallo. |
| Desactivar habla o escucha | Saltar ejercicios de micrófono o audio durante un rato. | Pensado para el transporte público y la oficina. |

## 4. Corrección y explicación

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Corrección inmediata | Cada respuesta se marca como correcta o incorrecta al momento. | Sonidos y animaciones propios, ninguno parecido a los de Duolingo. |
| Explicación del error | Explica por qué la respuesta es incorrecta, no solo cuál era la buena. | Gratis para todos y en castellano claro, centrada en la lógica que choca (ergativo, auxiliar, orden). |
| Respuesta alternativa | Muestra otra forma correcta de decirlo cuando la del usuario también vale. | Enseña la variación natural del euskera hablado dentro del batua. |
| Resumen de la lección | Pantalla final con XP, precisión y tiempo. | Mensaje con humor adulto, escrito para la app. |
| Revisión de la lección | Repasar después los ejercicios de la lección y sus explicaciones. | Agrupa los fallos por tipo de error gramatical. |
| Reportar un problema | El usuario marca un ejercicio que cree incorrecto. | Cada reporte confirmado se convierte en una regla del validador. |

## 5. Práctica y repaso

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Repaso inteligente | Repetición espaciada de lo que el usuario está olvidando. | Programa también las estructuras gramaticales, no solo las palabras. |
| Práctica de errores | Sesión con los ejercicios que el usuario ha fallado. | Agrupa por tipo de error para atacar la causa. |
| Práctica personalizada | Sesión que mezcla debilidades y repaso. | Se ajusta al motivo del usuario: trabajo, familia o vida diaria. |
| Lista de palabras | Vocabulario aprendido, con audio y fuerza de memoria. | Muestra la palabra con sus casos más usados. |
| Tarjetas de repaso | Práctica rápida de vocabulario con tarjetas. | Tarjetas con imagen y audio de contexto vasco. |
| Práctica de escucha | Sesión solo de comprensión oral. | Audio de situaciones reales: el mercado, la radio local, el frontón. |
| Práctica de habla | Sesión solo de producción oral. | Frases que el usuario dirá de verdad en su entorno. |
| Reto contrarreloj | Emparejar o responder lo más rápido posible. | Mecánica y nombre propios. |
| Práctica de gramática | Ejercicios centrados en un punto gramatical concreto. | Módulos para ergativo, auxiliares (nor, nor-nork, nor-nori-nork), casos y orden. |

## 6. Contenido extra

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Historias | Relatos cortos interactivos con preguntas de comprensión. | Historias con humor adulto ambientadas en Euskal Herria y con el elenco propio. |
| Historias avanzadas | Relatos más largos para B1 y B2. | Temas de vida adulta: trabajo, vecindario, crianza, política municipal sin partidismo. |
| Programa de audio | Episodios cortos tipo radio para comprensión oral. | Formato de radio local vasca, con entrevistas y anuncios inventados para la app. |
| Conversación guiada | Diálogo con un personaje (escrito o hablado) sobre una situación. | Situaciones de la visión: pedir en el txoko, quedar con la cuadrilla, hablar con el profesor de tus hijos. |
| Llamada con personaje | Conversación de voz libre con un personaje de la app. | Personaje propio que habla batua natural y se adapta al nivel. |
| Mundo explorable | Escenas interactivas en un lugar donde el usuario cumple una misión hablando. | Lugares vascos: un mercado, un caserío, un frontón, unas fiestas de pueblo. |
| Preparación de examen | Práctica orientada a las pruebas de perfil lingüístico. | Específica del contexto vasco; se presenta como preparación y nunca como certificado. |

## 7. Motivación y hábito

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| XP | Puntos por cada lección y ejercicio completado. | Nombre propio con raíz vasca. |
| Meta diaria de XP | Objetivo diario que el usuario puede ajustar. | Ligada a los minutos elegidos al empezar. |
| Racha | Días seguidos cumpliendo la meta. | Nombre y animaciones propios. |
| Protector de racha | Objeto que salva la racha un día sin práctica. | Nombre y diseño propios. |
| Recuperar la racha | Opción para recuperar una racha perdida poco después. | Sin presión culpable en los textos. |
| Hitos de racha | Celebraciones al llegar a 7, 30, 100 o 365 días. | Celebraciones ligadas a lo vasco sin estereotipo, en tono adulto. |
| Calendario de racha | Vista mensual de los días practicados. | Diseño propio. |
| Club de racha larga | Ventajas para usuarios con rachas muy largas. | Nombre y ventajas propias. |
| Vidas | Límite de errores para usuarios gratuitos. | Nombre y símbolo propios; se recuperan con tiempo, práctica o moneda. |
| Moneda | Moneda virtual ganada con lecciones y logros. | Nombre y diseño propios con raíz vasca. |
| Tienda | Lugar para gastar la moneda en protectores, vidas y potenciadores. | Diseño propio y catálogo propio. |
| Cofres de recompensa | Premios aleatorios al terminar lecciones o misiones. | Diseño y nombre propios. |
| Potenciador de XP | Multiplica la XP durante un tiempo. | Nombre propio. |
| Bonus de lección perfecta | Premio extra por terminar sin fallos. | Mensaje propio. |
| Bonus de combo | XP extra por varias respuestas correctas seguidas. | Animación propia. |
| Misiones diarias | Tres pequeños retos al día. | Retos que mezclan aprendizaje y vida real, como aprender las frases de una situación. |
| Reto mensual | Reto largo con insignia al completarlo. | Insignias ligadas a fechas del calendario vasco, sin caricatura. |
| Logros | Insignias por hitos acumulados. | Nombres y arte propios. |
| Puntuación de nivel | Número que resume el dominio del idioma. | Equivale de forma orientativa a A1-B2 y lo dice, porque es lo que importa a quien prepara un perfil. |
| Resumen del año | Resumen anual del progreso para compartir. | Diseño propio con el elenco de la app. |
| Avatar | Personaje del usuario que se puede personalizar. | Ropa y accesorios de la vida vasca actual, sin disfraces típicos. |
| Modo concentración | Sesión sin distracciones que bloquea otras apps hasta terminar. | Opcional, explicado en tono adulto. |

## 8. Social

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Perfil | Página con racha, XP, logros y nivel. | Muestra el nivel MCER y el motivo para aprender si el usuario quiere. |
| Seguir a amigos | Seguir a otros usuarios y ver su progreso. | Pensado para aprender con la pareja, la familia o compañeros de trabajo. |
| Buscar amigos | Encontrar amigos por nombre, contactos o enlace. | Invitación con texto propio. |
| Felicitar | Mandar un gesto de ánimo cuando un amigo logra algo. | Gesto y nombre propios. |
| Racha compartida | Racha que mantienen juntos dos amigos. | Encaja con el motivo familiar: padre o madre e hijos, o pareja. |
| Misión con amigos | Reto semanal que se completa entre dos. | Retos pensados para hacer en pareja o en familia. |
| Ligas semanales | Competición semanal por XP con ascensos y descensos. | Nombres de liga propios con raíz vasca. |
| Torneo de élite | Competición especial para las ligas más altas. | Nombre propio. |
| Duelo | Reto en tiempo real entre dos usuarios. | Formato y nombre propios. |
| Compartir progreso | Imagen para compartir en redes un hito o la racha. | Diseño propio y texto en euskera con traducción. |
| Privacidad social | Ocultar el perfil o salir de las ligas. | Visible y fácil de encontrar. |

## 9. Cuenta y sincronización

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Registro e inicio de sesión | Cuenta con correo, Apple o Google. | Textos propios en castellano. |
| Sincronización | Progreso igual en todos los dispositivos. | Sincroniza también el repaso de errores gramaticales, para seguir en la tablet lo empezado en el móvil. |
| Editar perfil | Cambiar nombre, foto, avatar y motivo. | El motivo se puede cambiar y reajusta la práctica personalizada. |
| Reiniciar progreso | Empezar de nuevo o repetir la prueba de nivel. | Pensado para quien retoma tras años. |
| Exportar y borrar datos | Descargar los datos o borrar la cuenta. | Cumple el RGPD. |

## 10. Notificaciones y widgets

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Recordatorio diario | Aviso a la hora elegida. | Textos propios con humor adulto, algunos en euskera sencillo. |
| Recordatorio inteligente | Ajusta la hora según cuándo practica el usuario. | Sin culpabilizar. |
| Avisos de racha en riesgo | Aviso cuando la racha está a punto de perderse. | Texto propio, nunca agresivo. |
| Avisos sociales y de liga | Avisos de amigos, felicitaciones y cambios de liga. | Textos propios. |
| Correo semanal | Resumen del progreso de la semana. | Incluye una frase de la semana con nota cultural. |
| Widget | Racha y meta del día en la pantalla de inicio. | Diseño propio con la mascota. |

## 11. Sin conexión

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Lecciones sin conexión | Hacer lecciones sin red. | Pensado para el monte y el transporte; las lecciones próximas se descargan solas. |
| Sincronización posterior | El progreso hecho sin red se sube al reconectar. | La racha y las misiones cuentan el día en que se practicó, aunque se suba días después desde el monte. |

## 12. Suscripción premium

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Plan premium | Suscripción con vidas ilimitadas, sin anuncios y práctica ilimitada. | Nombre propio. La explicación de errores sigue gratis para todos. |
| Plan premium con IA | Nivel superior con conversación y llamada con personaje. | Nombre propio. |
| Plan familiar | Una suscripción compartida entre varias personas. | Encaja con el motivo familiar de la visión. |
| Prueba gratuita | Periodo de prueba del plan premium. | Textos claros, sin trucos para la cancelación. |
| Anuncios para usuarios gratuitos | Anuncios entre lecciones. | Pocos, nunca a mitad de lección. |
| Recompensa por anuncio | Ver un anuncio voluntario a cambio de vidas o moneda. | Siempre opcional. |
| Compra de moneda | Comprar moneda con dinero real. | Precios claros. |

## 13. Ajustes y accesibilidad

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Ejercicios de habla y escucha | Activar o desactivar estos ejercicios. | Se compensa con más ejercicios de escritura para no perder práctica del auxiliar y los casos. |
| Sonido y vibración | Activar o desactivar efectos. | Sonidos propios. |
| Modo oscuro | Tema oscuro. | Colores propios con raíz vasca, sin el verde de Duolingo. |
| Tamaño de letra | Respeta el tamaño de letra del sistema. | Tipografía propia que soporta todos los tamaños. |
| Lector de pantalla | Todo se puede usar con VoiceOver y TalkBack. | El lector pronuncia el euskera con voz en euskera. |
| Movimiento reducido | Menos animaciones si el sistema lo pide. | La mascota propia tiene una versión estática para este modo. |

## 14. Ayuda

| Funcionalidad | Qué es | Qué la hace nuestra |
|---|---|---|
| Centro de ayuda | Preguntas frecuentes y contacto. | En castellano y con el tono de la app. |
| Contacto con soporte | Enviar una consulta o un fallo. | Los fallos de contenido alimentan las reglas del validador. |

## Fuera de alcance

Duolingo ofrece también lo siguiente. No entra en esta app porque la visión cubre
un solo curso, euskera desde castellano:

- Otros idiomas y cursos desde otras lenguas.
- Cursos de matemáticas, música y ajedrez.
- Examen certificado propio. La app prepara para los perfiles lingüísticos, pero no certifica.
- Herramientas para centros escolares y profesores.
- Integración con perfiles profesionales externos.
