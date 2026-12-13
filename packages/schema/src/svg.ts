// Subconjunto de SVG de las ilustraciones (docs/contenido.md): solo formas planas, sin texto, enlaces, estilos ni scripts.
// Lo comprueban el pipeline al compilar y el esquema `Pack` al recibir un paquete por red, con el mismo analizador.

/** Tope por ilustración: van dentro del paquete y la app las descarga con él. */
export const MAX_SVG_CHARS = 8 * 1024;

const ELEMENTS = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
const ATTRIBUTES = new Set([
  "xmlns", "viewBox", "d", "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "points",
  "fill", "fill-rule", "fill-opacity", "stroke", "stroke-width", "stroke-linejoin", "stroke-linecap", "stroke-opacity",
  "stroke-dasharray", "opacity", "transform",
]);
const SQUARE = /^0 0 (\d+(?:\.\d+)?) \1$/;

// Gramática cerrada: el documento entero es una secuencia de espacios y etiquetas. Los valores van entre comillas
// dobles y no llevan < > & ni comillas, así que no hay entidades ni texto que un lector XML pudiera leer de otra forma.
const TOKEN = /\s+|<([A-Za-z][\w:.-]*)((?:\s+[A-Za-z][\w:.-]*="[^"<>&]*")*)\s*(\/?)>|<\/([A-Za-z][\w:.-]*)\s*>/y;
const ATTR = /([A-Za-z][\w:.-]*)="([^"]*)"/g;

/** Los problemas de un SVG de ilustración; vacío si vale. */
export function svgProblems(svg: string): string[] {
  const problems = new Set<string>();
  if (svg.length > MAX_SVG_CHARS) problems.add(`pesa más de ${MAX_SVG_CHARS} caracteres`);
  const open: string[] = [];
  let roots = 0;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < svg.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(svg);
    if (!m) {
      problems.add(`no es una etiqueta de forma válida cerca de «${svg.slice(at, at + 20)}» (sin texto, comentarios, DOCTYPE, entidades ni comillas simples)`);
      break;
    }
    const [, name, attrs, selfClosing, closing] = m;
    if (closing) {
      if (open.pop() !== closing) problems.add(`</${closing}> no cierra la etiqueta abierta`);
      continue;
    }
    if (!name) continue;
    if (!ELEMENTS.has(name)) problems.add(`el elemento <${name}> no está permitido`);
    if (open.length === 0 && ++roots > 1) problems.add("solo puede haber un <svg> raíz");
    if (open.length === 0 && name !== "svg") problems.add("debe empezar por <svg>");
    const pairs = [...attrs.matchAll(ATTR)];
    for (const [, attr, value] of pairs) {
      if (!ATTRIBUTES.has(attr)) problems.add(`el atributo ${attr} de <${name}> no está permitido`);
      else if (/url\s*\(|script:/i.test(value)) problems.add(`el atributo ${attr} de <${name}> no puede apuntar fuera del dibujo`);
    }
    if (name === "svg" && !SQUARE.test(pairs.find(([, a]) => a === "viewBox")?.[2] ?? ""))
      problems.add('<svg> necesita un viewBox cuadrado que empiece en el origen ("0 0 N N")');
    if (!selfClosing) open.push(name);
  }
  if (roots === 0) problems.add("debe empezar por <svg>");
  if (open.length) problems.add(`falta cerrar <${open[open.length - 1]}>`);
  return [...problems];
}
