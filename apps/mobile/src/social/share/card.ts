// La imagen para compartir (P53): un hito, la racha o el resumen del año, con el texto en euskera y su
// traducción. Es un SVG cuadrado generado a partir de datos, igual en el móvil y en la web.
import type { YearSummary } from "@euskera/core";
import { colors } from "../../ui/tokens";
import { hitos, nombres } from "../../ui/nombres";

export type ShareSubject =
  | { kind: "streak"; days: number }
  | { kind: "milestone"; days: number }
  | { kind: "year"; summary: YearSummary; cast: readonly string[] };

/** Una frase en euskera con su traducción. */
export type Line = { eu: string; es: string };

export type ShareCard = { title: Line; lines: Line[]; svg: string; alt: string; fileName: string };

export const SIZE = 1080;
const MAX_CAST = 6;
const c = colors.light;

const list = (names: readonly string[], and: string) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
const dias = (n: number) => (n === 1 ? "1 día" : `${n} días`);

function content(s: ShareSubject): { title: Line; lines: Line[]; fileName: string } {
  if (s.kind === "year") {
    const y = s.summary;
    const cast = s.cast.slice(0, MAX_CAST);
    const lines: Line[] = [
      { eu: `${y.xp} urrats`, es: `${y.xp} ${nombres.xp} (puntos de experiencia)` },
      { eu: y.days === 1 ? "Egun batean ikasi dut" : `${y.days} egunetan ikasi dut`, es: `He estudiado ${dias(y.days)}` },
      { eu: `${y.lessons} ikasgai eginda`, es: `${y.lessons} ${y.lessons === 1 ? "lección hecha" : "lecciones hechas"}` },
      { eu: `${y.words} hitz ikasita`, es: `${y.words} ${y.words === 1 ? "palabra aprendida" : "palabras aprendidas"}` },
      { eu: `${nombres.racha} luzeena: ${y.bestStreak} egun`, es: `Mi ${nombres.racha} más larga: ${dias(y.bestStreak)}` },
    ];
    if (cast.length) lines.push({ eu: `${list(cast, "eta")} nirekin egon dira.`, es: `${list(cast, "y")} han estado conmigo.` });
    return { title: { eu: `Nire ${y.year}. urtea euskaraz`, es: `Mi año ${y.year} en euskera` }, lines, fileName: `urrats-${y.year}.png` };
  }
  const streak: Line = { eu: `${s.days} egun jarraian euskaraz`, es: `${dias(s.days)} ${s.days === 1 ? "seguido" : "seguidos"} en euskera` };
  const hito = s.kind === "milestone" ? hitos[s.days] : undefined;
  return {
    title: hito ? { eu: hito.eu, es: hito.es } : { eu: `${nombres.racha}: ${s.days} egun`, es: `Mi ${nombres.racha}: ${dias(s.days)}` },
    lines: [streak],
    fileName: `urrats-bidea-${s.days}.png`,
  };
}

const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Parte un texto en renglones de como mucho `max` caracteres, por palabras. */
export function wrap(text: string, max: number): string[] {
  const rows: string[] = [];
  for (const word of text.split(" ")) {
    const last = rows[rows.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= max) rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
  }
  return rows;
}

const FONT = "Atkinson Hyperlegible Next, Atkinson Hyperlegible, Helvetica, Arial, sans-serif";
const PAD = 96;

/** Renglones de texto: devuelve el SVG y dónde acaba. Los anchos por carácter son conservadores (≈0,6 em). */
function text(rows: string[], y: number, size: number, fill: string, weight: number) {
  const step = Math.round(size * 1.2);
  const svg = rows
    .map((r, i) => `<text x="${PAD}" y="${y + i * step}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}">${escape(r)}</text>`)
    .join("");
  return { svg, end: y + (rows.length - 1) * step };
}
const chars = (size: number) => Math.floor((SIZE - 2 * PAD) / (size * 0.6));

export function shareCard(subject: ShareSubject): ShareCard {
  const { title, lines, fileName } = content(subject);
  const year = subject.kind === "year";
  const [h1, h2, l1, l2] = year ? [56, 36, 36, 28] : [104, 52, 56, 40];
  const parts: string[] = [];
  let y = PAD + 150;
  const t1 = text(wrap(title.eu, chars(h1)), y, h1, c.primary, 700);
  const t2 = text(wrap(title.es, chars(h2)), t1.end + h2 * 1.5, h2, c.textMuted, 400);
  parts.push(t1.svg, t2.svg);
  y = t2.end + (year ? 70 : 140);
  for (const line of lines) {
    const a = text(wrap(line.eu, chars(l1)), y, l1, c.text, 700);
    const b = text(wrap(line.es, chars(l2)), a.end + l2 * 1.3, l2, c.textMuted, 400);
    parts.push(a.svg, b.svg);
    y = b.end + (year ? 50 : 90);
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">` +
    `<rect width="${SIZE}" height="${SIZE}" fill="${c.bg}"/>` +
    `<rect x="40" y="40" width="${SIZE - 80}" height="${SIZE - 80}" rx="48" fill="${c.surface}" stroke="${c.border}" stroke-width="3"/>` +
    `<text x="${PAD}" y="${PAD + 40}" font-family="${FONT}" font-size="40" font-weight="700" fill="${c.primary}">Urrats</text>` +
    parts.join("") +
    `<rect x="${PAD}" y="${SIZE - PAD - 40}" width="${SIZE - 2 * PAD}" height="12" rx="6" fill="${c.primary}"/>` +
    `</svg>`;
  const all = [title, ...lines];
  const join = (texts: string[]) => texts.map((t) => t.replace(/\.$/, "")).join(". ");
  const alt = `${join(all.map((l) => l.eu))}. (${join(all.map((l) => l.es))}.)`;
  return { title, lines, svg, alt, fileName };
}

/** El alto que ocupa el texto: el test comprueba que nunca se sale de la imagen. */
export function lastBaseline(svg: string): number {
  return Math.max(...[...svg.matchAll(/<text x="\d+" y="(\d+(?:\.\d+)?)"/g)].map((m) => Number(m[1])));
}
