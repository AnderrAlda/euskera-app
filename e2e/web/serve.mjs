// Servidor estático de la exportación web. Sirve /ruta como /ruta.html, como hace un hosting estático.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const [dist, port] = [process.env.DIST, Number(process.argv[2])];
if (!dist) throw new Error("falta DIST");
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".ico": "image/x-icon", ".png": "image/png", ".ttf": "font/ttf" };

createServer(async (req, res) => {
  let ruta;
  try {
    ruta = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  } catch {
    res.writeHead(400).end();
    return;
  }
  const candidatos = ruta.endsWith("/") ? [join(ruta, "index.html")] : extname(ruta) ? [ruta] : [`${ruta}.html`, join(ruta, "index.html")];
  for (const c of candidatos) {
    try {
      const cuerpo = await readFile(join(dist, c));
      res.writeHead(200, { "content-type": tipos[extname(c)] ?? "application/octet-stream" }).end(cuerpo);
      return;
    } catch { /* siguiente candidato */ }
  }
  res.writeHead(404).end("no encontrado");
}).listen(port, "127.0.0.1");
