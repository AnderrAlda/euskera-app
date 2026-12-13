// Pottok, la pottoka de la marca Urrats (P11). El dibujo sale de docs/marca/urrats.svg (docs/marca/iconos.mjs):
// un medallón de papel que se lee igual en claro y en oscuro. Quien la usa no depende de su forma.
import { Image } from "react-native";
import { nombres } from "./nombres";

const pottok = require("../../assets/images/pottok.png");

export function Mascota({ size = 120 }: { size?: number }) {
  return (
    <Image
      testID="mascota"
      source={pottok}
      accessible
      accessibilityRole="image"
      accessibilityLabel={nombres.mascota}
      style={{ width: size, height: size, alignSelf: "center" }}
    />
  );
}
