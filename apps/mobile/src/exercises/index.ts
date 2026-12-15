// Registro de ejercicios por `kind`. Es exhaustivo: un `kind` nuevo en el esquema no compila hasta tener entrada.
// `null` es un ejercicio que aún no tiene pantalla; la lección se lo salta (los de voz, `speak` y `say_image`, aún no la tienen).
import type { Exercise } from "@euskera/schema";
import { createElement, type ComponentType } from "react";
import { ChooseImage } from "./ChooseImage";
import { ChooseTranslation } from "./ChooseTranslation";
import { CompleteDialogue } from "./CompleteDialogue";
import { FillBlank } from "./FillBlank";
import { ListenChoose, ListenType } from "./Listen";
import { MatchPairs } from "./MatchPairs";
import { ReadAnswer } from "./ReadAnswer";
import { Translate } from "./Translate";
import type { ExerciseProps } from "./types";
import { needsAudio } from "../audio/clips";
import type { SentenceAudio } from "../audio/player";

type Registry = { [K in Exercise["kind"]]: ComponentType<ExerciseProps<K>> | null };

export const EXERCISES: Registry = {
  translate: Translate,
  choose_translation: ChooseTranslation,
  choose_image: ChooseImage,
  match_pairs: MatchPairs,
  fill_blank: FillBlank,
  complete_dialogue: CompleteDialogue,
  listen_type: ListenType,
  listen_choose: ListenChoose,
  speak: null,
  say_image: null,
  read_answer: ReadAnswer,
};

export const playable = (e: Exercise) => EXERCISES[e.kind] !== null;

/** Lo que se puede plantear con este paquete: además de tener pantalla, uno de escucha necesita el clip en el binario. */
export const playableWith = (audio: SentenceAudio) => (e: Exercise) => playable(e) && (!needsAudio(e) || audio.has(e.sentence));

/** Pinta el ejercicio con su componente; TypeScript no relaciona `kind` y props en un acceso dinámico, de ahí el cast. */
export function ExerciseView(props: ExerciseProps<Exercise["kind"]>) {
  return createElement(EXERCISES[props.exercise.kind] as ComponentType<ExerciseProps<Exercise["kind"]>>, props);
}

export type { ExerciseProps };
