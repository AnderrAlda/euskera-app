// Las ilustraciones del curso: SVG de un subconjunto pequeño y seguro, que la app pinta tal cual (docs/contenido.md).
import { ImageId } from "@euskera/schema";
import type { Image, Issue } from "./types";

/** Tope por ilustración: van dentro del paquete y la app las descarga con él. */
export const MAX_SVG_BYTES = 8 * 1024;

// Solo formas. Nada de texto, imágenes, enlaces, estilos, filtros ni scripts: lo que llega al móvil es dibujo plano.
const ELEMENTS = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
const ATTRIBUTES = new Set([
  "xmlns", "viewBox", "d", "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "points",
  "fill", "fill-rule", "fill-opacity", "stroke", "stroke-width", "stroke-linejoin", "stroke-linecap", "stroke-opacity", "stroke-dasharray",
  "opacity", "transform",
]);
const SQUARE = /^0 0 (\d+(?:\.\d+)?) \1$/;

/** El id de una imagen es el nombre de su archivo sin `.svg`. */
export const imageIdOf = (file: string) => file.replace(/^.*\//, "").replace(/\.svg$/, "");

/** Valida un SVG de content/images/ y devuelve la imagen o sus problemas. */
export function checkSvg(file: string, svg: string): Image | Issue[] {
  const issues: string[] = [];
  const id = imageIdOf(file);
  if (!file.endsWith(".svg")) issues.push("una ilustración es un archivo .svg");
  if (!ImageId.safeParse(id).success) issues.push(`el nombre «${id}» no vale como id de imagen (minúsculas, cifras, _ . -)`);
  if (Buffer.byteLength(svg) > MAX_SVG_BYTES) issues.push(`pesa más de ${MAX_SVG_BYTES} bytes`);
  if (/<!|<\?(?!xml\s)/.test(svg)) issues.push("no admite DOCTYPE, entidades, CDATA ni instrucciones de proceso");

  const tags = [...svg.matchAll(/<\s*(\/?)\s*([^\s/>]+)([^>]*)>/g)].filter((m) => !m[2].startsWith("?") && !m[2].startsWith("!"));
  if (tags[0]?.[2] !== "svg") issues.push("debe empezar por <svg>");
  for (const [, closing, name, rest] of tags) {
    if (!ELEMENTS.has(name)) issues.push(`el elemento <${name}> no está permitido`);
    if (closing) continue;
    const attrs = [...rest.matchAll(/([^\s=/]+)\s*=\s*"([^"]*)"/g)];
    for (const [, attr, value] of attrs) {
      if (!ATTRIBUTES.has(attr)) issues.push(`el atributo ${attr} de <${name}> no está permitido`);
      else if (/url\s*\(|javascript:/i.test(value)) issues.push(`el atributo ${attr} de <${name}> no puede apuntar fuera del dibujo`);
    }
    if (name === "svg" && !SQUARE.test(attrs.find(([, a]) => a === "viewBox")?.[2] ?? ""))
      issues.push('<svg> necesita un viewBox cuadrado que empiece en el origen ("0 0 N N")');
  }
  if (issues.length) return [...new Set(issues)].map((message) => ({ file, path: [], message }));
  return { id, file, svg: svg.trim() };
}
