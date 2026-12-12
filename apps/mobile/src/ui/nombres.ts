// Nombres de trabajo de las mecánicas visibles. P11 sustituye solo este archivo.
export const nombres = {
  mascota: "Tu guía",
  xp: "Puntos de práctica",
  racha: "Racha",
  protectorDeRacha: "Protector de racha",
  vidas: "Vidas",
  moneda: "Monedas",
  cofre: "Cofre",
  liga: "Liga",
  torneo: "Torneo de élite",
  duelo: "Duelo",
} as const;

/** Las ligas de menor a mayor (montes de Euskal Herria por altura); la última es el torneo de élite. */
export const ligas = ["Jaizkibel", "Larrun", "Anboto", "Gorbeia", "Aizkorri", "Orhi", "Hiru Erregeen Mahaia"] as const;

/** Los gestos para felicitar a un amigo (P50), con su emoji. */
export const gestos = {
  aupa: { nombre: "Aupa!", emoji: "💪" },
  zorionak: { nombre: "Zorionak!", emoji: "🎉" },
  txapeldun: { nombre: "Txapeldun!", emoji: "🏆" },
} as const;
