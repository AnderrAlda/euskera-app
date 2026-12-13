// La tipografía de la marca (P11): Atkinson Hyperlegible Next, una familia con los tres pesos que usan los tokens.
import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_600SemiBold,
  AtkinsonHyperlegibleNext_700Bold,
} from "@expo-google-fonts/atkinson-hyperlegible-next";
import type { FontFamilyDefinition } from "expo-font";
import { fontFamily } from "./tokens";

export const fuentes: FontFamilyDefinition[] = [
  {
    fontFamily,
    fontDefinitions: [
      { path: AtkinsonHyperlegibleNext_400Regular, weight: 400 },
      { path: AtkinsonHyperlegibleNext_600SemiBold, weight: 600 },
      { path: AtkinsonHyperlegibleNext_700Bold, weight: 700 },
    ],
  },
];
