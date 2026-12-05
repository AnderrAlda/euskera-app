// Prototipo desechable: ¿cubre el formato cada fila de contenido de PRODUCT.md?
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { Pack } from "./schema.ts";
import { grade, expand } from "./grade.ts";

const PRODUCT = process.argv[2] ?? new URL("../../../PRODUCT.md", import.meta.url).pathname;
const pack = Pack.parse(parse(readFileSync(new URL("./sample.yaml", import.meta.url), "utf8")));

// Cada fila de las secciones de contenido se cubre con una ruta del paquete de muestra
// (debe existir y validar) o se declara derivada / de ejecución con su motivo.
type Cover = { path: string } | { derived: string } | { runtime: string };
const ex = (k: string) => ({ path: `units.0.lessons.0.exercises[kind=${k}]` });
const MAP: Record<string, Cover> = {
  // 2. Camino
  "Camino de unidades": { path: "units" }, "Secciones por nivel": { path: "units.0.cefr" },
  "Lección corta": { path: "units.0.lessons.0.newWords" }, "Guía de la unidad": { path: "units.0.guide" },
  "Nota cultural": { path: "units.0.notes" }, "Punto de control": { path: "units.0.lessons[kind=checkpoint]" },
  "Saltar adelante": { path: "units.0.lessons[kind=jump_test]" }, "Lección de maestría": { path: "units.0.lessons[kind=mastery]" },
  "Repaso de unidad": { path: "units.0.lessons[kind=unit_review]" },
  "Recompensas en el camino": { runtime: "lo decide el motor de recompensas, no el contenido" },
  "Personajes recurrentes": { path: "characters" },
  // 3. Ejercicios
  "Traducir al euskera": ex("translate"), "Traducir al castellano": ex("translate"), "Banco de palabras": ex("translate"),
  "Elegir la traducción": ex("choose_translation"), "Elegir la imagen": ex("choose_image"), "Emparejar parejas": ex("match_pairs"),
  "Completar el hueco": ex("fill_blank"), "Completar el diálogo": ex("complete_dialogue"), "Escuchar y escribir": ex("listen_type"),
  "Escuchar y elegir": ex("listen_choose"), "Hablar": ex("speak"), "Decir la palabra de la imagen": ex("say_image"),
  "Leer y responder": ex("read_answer"), "Pistas por palabra": { path: "sentences.0.tokens" },
  "Tolerancia a erratas": { path: "sentences.0.tokens.1.stem" },
  "Desactivar habla o escucha": { derived: "se deriva del kind del ejercicio (speak, say_image, listen_*)" },
  // 4. Corrección
  "Corrección inmediata": { runtime: "corrector local" }, "Explicación del error": { path: "sentences.1.explanations" },
  "Respuesta alternativa": { path: "sentences.0.euAccepted" }, "Resumen de la lección": { runtime: "eventos de la lección" },
  "Revisión de la lección": { derived: "eventos de respuesta + explanations con tag" }, "Reportar un problema": { runtime: "evento de reporte con id de ejercicio" },
  // 5. Práctica
  "Repaso inteligente": { derived: "SRS sobre words/sentences + tags de tokens" }, "Práctica de errores": { derived: "eventos de fallo" },
  "Práctica personalizada": { derived: "SRS + motivo del perfil" }, "Lista de palabras": { path: "words.0.forms" },
  "Tarjetas de repaso": { path: "words.0.image" }, "Práctica de escucha": { derived: "filtro listen_*" },
  "Práctica de habla": { derived: "filtro speak/say_image" }, "Reto contrarreloj": { derived: "match_pairs generado desde words" },
  "Práctica de gramática": { path: "grammar" },
  // 6. Contenido extra
  "Historias": { path: "stories" }, "Historias avanzadas": { path: "stories.0.cefr" }, "Programa de audio": { path: "episodes" },
  "Conversación guiada": { path: "conversations" }, "Llamada con personaje": { path: "calls" }, "Mundo explorable": { path: "scenes" },
  "Preparación de examen": { path: "exams" },
  // 1. Primeros pasos: solo la prueba de nivel es contenido
  "Prueba de nivel": { path: "placement" },
};

const get = (root: any, path: string): unknown =>
  path.split(".").reduce((o: any, seg) => {
    if (o == null) return undefined;
    const m = seg.match(/^(\w+)\[(\w+)=(\w+)\]$/);
    if (m) return o[m[1]]?.find((x: any) => x[m[2]] === m[3]);
    return o[seg];
  }, root);

// Filas de las tablas en las secciones de contenido (2-6) y la prueba de nivel.
const rows: string[] = [];
let sec = 0;
for (const l of readFileSync(PRODUCT, "utf8").split("\n")) {
  const h = l.match(/^## (\d+)\./); if (h) sec = +h[1];
  const r = l.match(/^\| ([^|]+?) \|/);
  if (r && r[1] !== "Funcionalidad" && !r[1].startsWith("---") && ((sec >= 2 && sec <= 6) || r[1] === "Prueba de nivel")) rows.push(r[1]);
}
let fail = 0;
for (const r of rows) {
  const c = MAP[r];
  if (!c) { console.log("SIN CUBRIR  ", r); fail++; continue; }
  if ("path" in c) {
    const v = get(pack, c.path);
    const ok = v !== undefined && !(Array.isArray(v) && v.length === 0);
    console.log(ok ? "contenido   " : "FALTA MUESTRA", r.padEnd(32), c.path); if (!ok) fail++;
  } else console.log("derivada/rt ", r.padEnd(32), "derived" in c ? c.derived : c.runtime);
}
const unused = Object.keys(MAP).filter((k) => !rows.includes(k));
if (unused.length) { console.log("MAPA SOBRANTE", unused); fail++; }

// Corrector: casos que la visión exige.
const S = Object.fromEntries(pack.sentences.map((s) => [s.id, s]));
const cases: [string, "eu" | "es", string, string][] = [
  ["s_gaur_mendira", "eu", "Mendira noa gaur", "correct"],      // orden libre
  ["s_gaur_mendira", "eu", "gaur mensira noa", "typo"],        // errata en la raíz
  ["s_gaur_mendira", "eu", "gaur mendian noa", "wrong"],       // caso equivocado: no es errata aunque dist=2
  ["s_etxean", "eu", "etxea nago", "wrong"],                   // dist=1 pero en el sufijo: gramática
  ["s_etxean", "eu", "extean nago", "typo"],
  ["s_nik_kafea", "eu", "ni kafe bat nahi dut", "wrong"],      // ergativo
  ["s_nik_kafea", "eu", "kafe bat nahi dut", "correct"],       // sujeto omitido
  ["s_nik_kafea", "es", "Quiero un café", "correct"],
  ["s_koadrila", "eu", "koadrilarekin afaltzen dut ostiraletan", "correct"],
];
for (const [sid, to, ans, want] of cases) {
  const v = grade(S[sid] as any, to, ans);
  const ok = v.kind === want; if (!ok) fail++;
  console.log(ok ? "ok  " : "MAL ", `${sid} ${to} "${ans}" -> ${v.kind}${"why" in v && v.why ? " · " + v.why : ""}`);
}
console.log("variantes de s_koadrila:", expand("{ostiraletan / koadrilarekin afaltzen dut}").length);
console.log(fail ? `FALLOS: ${fail}` : "TODO CUBIERTO");
process.exit(fail ? 1 : 0);
