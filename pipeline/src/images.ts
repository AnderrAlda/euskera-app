// Las ilustraciones del curso: un SVG por archivo en content/images/, del subconjunto que define @euskera/schema.
import { ImageId, svgProblems } from "@euskera/schema";
import type { Image, Issue } from "./types";

/** El id de una imagen es el nombre de su archivo sin `.svg`. */
export const imageIdOf = (file: string) => file.replace(/^.*\//, "").replace(/\.svg$/, "");

/** Valida un archivo de content/images/ y devuelve la imagen o sus problemas. */
export function checkSvg(file: string, svg: string): Image | Issue[] {
  const id = imageIdOf(file);
  const problems = [
    ...(file.endsWith(".svg") ? [] : ["una ilustración es un archivo .svg"]),
    ...(ImageId.safeParse(id).success ? [] : [`el nombre «${id}» no vale como id de imagen (minúsculas, cifras, _ . -)`]),
    ...svgProblems(svg.trim()),
  ];
  if (problems.length) return problems.map((message) => ({ file, path: [], message }));
  return { id, file, svg: svg.trim() };
}
