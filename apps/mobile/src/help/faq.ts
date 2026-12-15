// Preguntas frecuentes del centro de ayuda (roadmap P82). En castellano, tuteando y con el tono de docs/contenido.md.
// Las cifras salen de las reglas de @euskera/core para que la ayuda no se quede atrás si cambian.
import { RULES, type ReportTopic } from "@euskera/core";
import { nombres } from "../ui/nombres";

export type Faq = { id: string; q: string; a: string };

const hours = RULES.LIFE_REGEN_MS / 3_600_000;

export const FAQ: readonly Faq[] = [
  {
    id: "vidas",
    q: `¿Cómo funcionan las ${nombres.vidas}?`,
    a: `Tienes ${RULES.MAX_LIVES}. Cada fallo en una lección cuesta una y recuperas una cada ${hours} horas. Si te quedas sin ninguna, en la tienda puedes rellenarlas con ${nombres.moneda}.`,
  },
  {
    id: "racha",
    q: `¿Qué cuenta para tu ${nombres.racha}?`,
    a: `Llegar a tu meta del día (los ${nombres.xp} que eliges en los ajustes), según la hora de tu móvil. El ${nombres.protectorDeRacha} salva un día sin llegar; puedes llevar hasta ${RULES.MAX_SHIELDS}, o ${RULES.CLUB_MAX_SHIELDS} en el club ${nombres.club}.`,
  },
  {
    id: "nivel",
    q: "¿Qué significa mi nivel A1, A2, B1…?",
    a: "Es una equivalencia orientativa con el Marco Común Europeo (MCER) según las unidades que dominas. Sirve para saber por dónde vas, no es un certificado oficial.",
  },
  {
    id: "sin-red",
    q: "¿Puedo practicar sin conexión?",
    a: "Sí. El curso va dentro de la app y tu progreso se guarda en el móvil. Si tienes cuenta, se sincroniza cuando vuelve la conexión.",
  },
  {
    id: "cuenta",
    q: "¿Para qué sirve crear una cuenta?",
    a: "Para no perder tu progreso si cambias de móvil, usarlo en varios a la vez y seguir a tus amigos. Sin cuenta, todo se queda en este dispositivo.",
  },
  {
    id: "codigo",
    q: "No me llega el código para entrar",
    a: "Mira en la carpeta de spam o de promociones y comprueba que el correo está bien escrito. El código caduca a los 10 minutos: si ha pasado más, pide otro.",
  },
  {
    id: "respuesta",
    q: "Mi respuesta era correcta y me la ha dado por mala",
    a: "Puede pasar: el euskera admite más formas de las que hemos previsto. Pulsa «Reportar un problema» en ese mismo ejercicio, o escríbenos aquí abajo. Cada reporte lo revisa una persona y, si tienes razón, se corrige para todos.",
  },
  {
    id: "datos",
    q: "¿Cómo descargo o borro mis datos?",
    a: "Con cuenta, en Perfil → Ver tu cuenta tienes «Descargar mis datos», «Reiniciar el progreso» y «Borrar la cuenta», que elimina también lo que hay en el servidor. Sin cuenta, todo está solo en este móvil: al desinstalar la app desaparece.",
  },
];

export const TOPICS: readonly { value: ReportTopic; title: string; hint: string }[] = [
  { value: "contenido", title: "Un fallo en el curso", hint: "Una frase rara, una traducción que no cuadra o una respuesta que debería valer." },
  { value: "app", title: "Algo no funciona", hint: "Un botón que no responde, una pantalla que se queda en blanco…" },
  { value: "cuenta", title: "Mi cuenta", hint: "Entrar, el código, la sincronización o tus datos." },
  { value: "idea", title: "Una idea", hint: "Algo que echas en falta o que harías de otra manera." },
  { value: "otro", title: "Otra cosa", hint: "Lo que sea que no encaje arriba." },
];
