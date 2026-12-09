// Registro de ejercicios por `kind`. Es exhaustivo: un `kind` nuevo en el esquema no compila hasta tener entrada.
// `null` es un ejercicio que aún no tiene pantalla; la lección se lo salta (P18 trae los de audio y voz).
import type { Exercise } from "@euskera/schema";
import { createElement, type ComponentType } from "react";
import { ChooseImage } from "./ChooseImage";
import { ChooseTranslation } from "./ChooseTranslation";
import { CompleteDialogue } from "./CompleteDialogue";
import { FillBlank } from "./FillBlank";
import { MatchPairs } from "./MatchPairs";
import { ReadAnswer } from "./ReadAnswer";
import { Translate } from "./Translate";
import type { ExerciseProps } from "./types";

type Registry = { [K in Exercise["kind"]]: ComponentType<ExerciseProps<K>> | null };

export const EXERCISES: Registry = {
  translate: Translate,
  choose_translation: ChooseTranslation,
  choose_image: ChooseImage,
  match_pairs: MatchPairs,
  fill_blank: FillBlank,
  complete_dialogue: CompleteDialogue,
  listen_type: null,
  listen_choose: null,
  speak: null,
  say_image: null,
  read_answer: ReadAnswer,
};

export const playable = (e: Exercise) => EXERCISES[e.kind] !== null;

/** Pinta el ejercicio con su componente; TypeScript no relaciona `kind` y props en un acceso dinámico, de ahí el cast. */
export function ExerciseView(props: ExerciseProps<Exercise["kind"]>) {
  return createElement(EXERCISES[props.exercise.kind] as ComponentType<ExerciseProps<Exercise["kind"]>>, props);
}

export type { ExerciseProps };
