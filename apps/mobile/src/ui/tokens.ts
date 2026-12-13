export type Scheme = "light" | "dark";

export type ColorToken =
  | "bg"
  | "surface"
  | "border"
  | "text"
  | "textMuted"
  | "primary"
  | "onPrimary"
  | "success"
  | "danger"
  | "track"
  | "focus";

export type Palette = Record<ColorToken, string>;

// Marca Urrats (P11, docs/marca): azul pizarra sobre papel crudo. El verde solo es "correcto", y azulado.
export const colors: Record<Scheme, Palette> = {
  light: {
    bg: "#f4efe6",
    surface: "#fffdf9",
    border: "#7b7366",
    text: "#1c1b19",
    textMuted: "#59544b",
    primary: "#16506e",
    onPrimary: "#ffffff",
    success: "#1e6b57",
    danger: "#a63a20",
    track: "#ddd5c6",
    focus: "#16506e",
  },
  dark: {
    bg: "#11161a",
    surface: "#1b2227",
    border: "#7d8a93",
    text: "#eef2f4",
    textMuted: "#aab6bd",
    primary: "#7cc0e0",
    onPrimary: "#08202c",
    success: "#6fcfb4",
    danger: "#ff9b85",
    track: "#2f3a41",
    focus: "#9ad0ea",
  },
};

export const contrastPairs: readonly { fg: ColorToken; bg: ColorToken; min: 4.5 | 3 }[] = [
  { fg: "text", bg: "bg", min: 4.5 },
  { fg: "text", bg: "surface", min: 4.5 },
  { fg: "textMuted", bg: "bg", min: 4.5 },
  { fg: "textMuted", bg: "surface", min: 4.5 },
  { fg: "onPrimary", bg: "primary", min: 4.5 },
  { fg: "success", bg: "bg", min: 4.5 },
  { fg: "success", bg: "surface", min: 4.5 },
  { fg: "danger", bg: "bg", min: 4.5 },
  { fg: "danger", bg: "surface", min: 4.5 },
  { fg: "primary", bg: "bg", min: 4.5 },
  { fg: "primary", bg: "surface", min: 3 },
  { fg: "border", bg: "bg", min: 3 },
  { fg: "border", bg: "surface", min: 3 },
  { fg: "primary", bg: "track", min: 3 },
  { fg: "focus", bg: "bg", min: 3 },
  { fg: "focus", bg: "surface", min: 3 },
];

/** Atkinson Hyperlegible Next (OFL 1.1), cargada en el layout raíz con sus pesos 400, 600 y 700. */
export const fontFamily = "AtkinsonHyperlegibleNext";

export type TypeVariant = "title" | "heading" | "body" | "label" | "caption";

export const type: Record<TypeVariant, { fontSize: number; lineHeight: number; fontWeight: "400" | "600" | "700" }> = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: "600" },
  body: { fontSize: 17, lineHeight: 24, fontWeight: "400" },
  label: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16 } as const;
