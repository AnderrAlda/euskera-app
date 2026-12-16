// El título del documento en web (WCAG 2.4.2, P81): la pantalla y la marca. En nativo no se usa.
import { nombres } from "./nombres";

const PANTALLAS: Record<string, string> = {
  "": "Camino",
  practica: "Práctica",
  misiones: "Misiones",
  tienda: "Tienda",
  perfil: "Perfil",
  ajustes: "Ajustes",
  amigos: "Amigos",
  amigo: "Amigo",
  avatar: "Avatar",
  ayuda: "Ayuda",
  bienvenida: "Bienvenida",
  compartir: "Compartir",
  conversacion: "Conversación",
  cuenta: "Cuenta",
  duelo: nombres.duelo,
  episodio: "Episodio",
  escena: "Escena",
  examen: "Examen",
  guia: "Guía",
  historia: "Historia",
  lasterketa: nombres.reto,
  leccion: "Lección",
  liga: nombres.liga,
  medir: "Medida del registro",
  muestra: "Sistema de diseño",
  nivel: "Prueba de nivel",
  palabras: "Palabras",
  premium: nombres.premium,
  privacidad: "Privacidad",
  proba: "Prueba",
  racha: nombres.racha,
  tarjetas: "Tarjetas",
};

export function titulo(pathname: string): string {
  const pantalla = PANTALLAS[pathname.split("/")[1] ?? ""];
  return pantalla ? `${pantalla} · Urrats` : "Urrats";
}
