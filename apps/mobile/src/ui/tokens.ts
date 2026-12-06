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

// Paleta provisional (P11 la sustituye). Azul "itsaso", éxito verdeazulado, nada de verde vivo.
export const colors: Record<Scheme, Palette> = {
  light: {
    bg: "#faf6ef",
    surface: "#ffffff",
    border: "#7a7468",
    text: "#1b1a17",
    textMuted: "#5c574e",
    primary: "#0b4f8a",
    onPrimary: "#ffffff",
    success: "#0b6e78",
    danger: "#b3261e",
    track: "#ddd7ca",
    focus: "#0b4f8a",
  },
  dark: {
    bg: "#14120f",
    surface: "#211e1a",
    border: "#8a8477",
    text: "#f3eee6",
    textMuted: "#b8b0a3",
    primary: "#6fb0f0",
    onPrimary: "#0a1a2b",
    success: "#4cc9d4",
    danger: "#ff8a80",
    track: "#3d3830",
    focus: "#8cc4f7",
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
