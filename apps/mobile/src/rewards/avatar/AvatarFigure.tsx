// El dibujo del avatar (P39): capas de formas simples, sin imágenes ni dependencias nativas.
// Cada prenda es una capa con `testID` `avatar-piece-<id>`; el lector de pantalla oye la lista de lo que lleva.
import type { Outfit } from "@euskera/core";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { useTheme } from "../../ui/theme";
import { pieceName } from "./pieces";

const SKIN = "#d9a77f";
const HAIR = "#3b2a20";
const INK = "#1c1b19";

const TOPS: Record<string, { color: string; trim?: string }> = {
  kamiseta: { color: "#2f7d9a" },
  jertsea: { color: "#8a3b2f", trim: "#6e2c22" },
  euritakoa: { color: "#e0b21b", trim: "#b68d0c" },
  neoprenoa: { color: "#1f2a30", trim: "#2f9ac8" },
};

export function outfitLabel(o: Outfit) {
  return `Tu avatar lleva: ${[o.head, o.top, o.extra].filter((x) => x !== null).map(pieceName).join(", ")}`;
}

export function AvatarFigure({ outfit, size = 160, testID }: { outfit: Outfit; size?: number; testID?: string }) {
  const { colors } = useTheme();
  // Todas las medidas en fracciones del lado.
  const box = (l: number, t: number, w: number, h: number, extra: ViewStyle = {}): ViewStyle => ({
    position: "absolute", left: l * size, top: t * size, width: w * size, height: h * size, ...extra,
  });
  const r = (f: number) => f * size;
  const top = TOPS[outfit.top] ?? TOPS.kamiseta;
  const piece = (id: string, style: ViewStyle, children?: React.ReactNode) => (
    <View key={id} testID={`avatar-piece-${id}`} style={style}>{children}</View>
  );

  return (
    <View
      testID={testID}
      accessible
      role="img"
      accessibilityLabel={outfitLabel(outfit)}
      style={[styles.frame, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.track }]}
    >
      {/* Cuerpo y cuello */}
      <View style={box(0.42, 0.56, 0.16, 0.14, { backgroundColor: SKIN })} />
      {piece(outfit.top, box(0.16, 0.66, 0.68, 0.4, { backgroundColor: top.color, borderTopLeftRadius: r(0.2), borderTopRightRadius: r(0.2) }), (
        <>
          {outfit.top === "jertsea" && <View style={box(0.24, 0, 0.2, 0.05, { backgroundColor: top.trim, borderRadius: r(0.03) })} />}
          {outfit.top === "euritakoa" && <View style={box(0.17, -0.04, 0.34, 0.1, { borderColor: top.trim, borderWidth: r(0.025), borderRadius: r(0.06) })} />}
          {outfit.top === "neoprenoa" && <View style={box(0.32, 0.02, 0.04, 0.3, { backgroundColor: top.trim })} />}
        </>
      ))}
      {/* Cabeza, pelo y ojos */}
      <View style={box(0.3, 0.2, 0.4, 0.42, { backgroundColor: SKIN, borderRadius: r(0.2) })} />
      {outfit.head === null && <View style={box(0.3, 0.18, 0.4, 0.16, { backgroundColor: HAIR, borderTopLeftRadius: r(0.2), borderTopRightRadius: r(0.2) })} />}
      <View style={box(0.39, 0.38, 0.05, 0.05, { backgroundColor: INK, borderRadius: r(0.025) })} />
      <View style={box(0.56, 0.38, 0.05, 0.05, { backgroundColor: INK, borderRadius: r(0.025) })} />
      <View style={box(0.45, 0.5, 0.1, 0.025, { backgroundColor: INK, borderRadius: r(0.0125) })} />
      {/* Lo que va en la cabeza */}
      {outfit.head === "txanoa" &&
        piece("txanoa", box(0.28, 0.1, 0.44, 0.22, { backgroundColor: "#2f6b4f", borderTopLeftRadius: r(0.22), borderTopRightRadius: r(0.22) }), (
          <View style={box(0.17, -0.06, 0.1, 0.1, { backgroundColor: "#f4efe6", borderRadius: r(0.05) })} />
        ))}
      {outfit.head === "kapela" &&
        piece("kapela", box(0.29, 0.13, 0.42, 0.16, { backgroundColor: "#a63a20", borderTopLeftRadius: r(0.2), borderTopRightRadius: r(0.2) }), (
          <View style={box(0.3, 0.13, 0.26, 0.05, { backgroundColor: "#7e2b17", borderRadius: r(0.025) })} />
        ))}
      {outfit.head === "kaskoa" &&
        piece("kaskoa", box(0.26, 0.11, 0.48, 0.2, { backgroundColor: "#16506e", borderTopLeftRadius: r(0.24), borderTopRightRadius: r(0.24), borderBottomWidth: r(0.03), borderColor: "#fffdf9" }))}
      {/* Complemento */}
      {outfit.extra === "lepokoa" &&
        piece("lepokoa", box(0.34, 0.6, 0.32, 0.09, { backgroundColor: "#c8553d", borderRadius: r(0.045) }))}
      {outfit.extra === "betaurrekoak" &&
        piece("betaurrekoak", box(0.33, 0.35, 0.34, 0.1), (
          <>
            <View style={box(0, 0, 0.15, 0.1, { backgroundColor: INK, borderRadius: r(0.03) })} />
            <View style={box(0.19, 0, 0.15, 0.1, { backgroundColor: INK, borderRadius: r(0.03) })} />
            <View style={box(0.14, 0.03, 0.06, 0.02, { backgroundColor: INK })} />
          </>
        ))}
      {outfit.extra === "entzungailuak" &&
        piece("entzungailuak", box(0.24, 0.14, 0.52, 0.36), (
          <>
            <View style={box(0.04, 0, 0.44, 0.24, { borderColor: INK, borderWidth: r(0.03), borderBottomWidth: 0, borderTopLeftRadius: r(0.22), borderTopRightRadius: r(0.22) })} />
            <View style={box(0, 0.2, 0.1, 0.14, { backgroundColor: INK, borderRadius: r(0.04) })} />
            <View style={box(0.42, 0.2, 0.1, 0.14, { backgroundColor: INK, borderRadius: r(0.04) })} />
          </>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({ frame: { overflow: "hidden", alignSelf: "center" } });
