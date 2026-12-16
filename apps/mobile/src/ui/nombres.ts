// Nombres de las mecánicas visibles: marca Urrats (P11, docs/marca). Toda la UI los toma de aquí.
// Son nombres propios en euskera: con mayúscula como etiqueta ("Bidea: 6 días") y en las cantidades,
// la raíz invariable tras el número ("10 urrats", "3 arnas"), que en euskera no cambia en plural.
export const nombres = {
  mascota: "Pottok",
  xp: "Urratsak",
  racha: "Bidea",
  protectorDeRacha: "Aterkia",
  vidas: "Arnasak",
  moneda: "Txanponak",
  cofre: "Motxila",
  liga: "Gailurra",
  torneo: "Torneo de élite",
  duelo: "Duelo",
  /** La racha compartida entre dos amigos (P51): «compañeros de camino». */
  rachaCompartida: "Bidelagunak",
  /** El reto contrarreloj de emparejar (P30): «carrera». */
  reto: "Lasterketa",
  /** El club de racha larga (P34): «camino largo». */
  club: "Bide Luzea",
  /** Los planes de pago (P66): «Urrats Plus» y el de la conversación con IA, «Hizketa» (conversación). */
  premium: "Urrats Plus",
  premiumIa: "Urrats Hizketa",
} as const;

/** Las celebraciones de los hitos de racha (P34), en tono adulto. */
export const hitos: Record<number, { eu: string; es: string }> = {
  7: { eu: "Zazpi egun!", es: "Una semana entera. Ya es costumbre." },
  30: { eu: "Hilabete bat!", es: "Un mes de euskera, día a día." },
  100: { eu: "Ehun egun!", es: "Cien días. Esto ya es tuyo." },
  365: { eu: "Urte bat!", es: "Un año entero de camino en euskera." },
};

/** Una cantidad de XP, vidas o monedas: el número y la raíz en euskera. */
export const cuenta = {
  xp: (n: number) => `${n} urrats`,
  vidas: (n: number) => `${n} arnas`,
  moneda: (n: number) => `${n} txanpon`,
} as const;

/** Las ligas de menor a mayor (montes de Euskal Herria por altura); la última es el torneo de élite. */
export const ligas = ["Jaizkibel", "Larrun", "Anboto", "Gorbeia", "Aizkorri", "Orhi", "Hiru Erregeen Mahaia"] as const;

/** Los gestos para felicitar a un amigo (P50), con su emoji. */
export const gestos = {
  aupa: { nombre: "Aupa!", emoji: "💪" },
  zorionak: { nombre: "Zorionak!", emoji: "🎉" },
  txapeldun: { nombre: "Txapeldun!", emoji: "🏆" },
} as const;

/** Qué cuenta un logro (P38): `core` lo dice con los nombres de trabajo; la app pone los de la marca. */
const LOGROS: Record<string, string> = { streak: `Mejor ${nombres.racha} en días`, xp: `${nombres.xp} ganados` };
export const achievementWhat = (a: { id: string; what: string }) => LOGROS[a.id] ?? a.what;
