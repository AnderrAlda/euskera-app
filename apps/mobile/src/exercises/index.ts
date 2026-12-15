// Registro de ejercicios por `kind`. Es exhaustivo: un `kind` nuevo en el esquema no compila hasta tener entrada.
// `null` es un ejercicio que aún no tiene pantalla; la lección se lo salta. Los de habla necesitan además el reconocedor.
import type { Exercise } from "@euskera/schema";
import { createElement, type ComponentType } from "react";
import { ChooseImage } from "./ChooseImage";
import { ChooseTranslation } from "./ChooseTranslation";
import { CompleteDialogue } from "./CompleteDialogue";
import { FillBlank } from "./FillBlank";
import { ListenChoose, ListenType } from "./Listen";
import { MatchPairs } from "./MatchPairs";
import { ReadAnswer } from "./ReadAnswer";
import { SayImage, Speak } from "./Speak";
import { Translate } from "./Translate";
import type { ExerciseProps } from "./types";
import { needsAudio } from "../audio/clips";
import type { SentenceAudio } from "../audio/player";
import { needsRecognizer, recognizer } from "../speech/recognizer";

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
  speak: Speak,
  say_image: SayImage,
  read_answer: ReadAnswer,
};

/** Un ejercicio de habla se salta mientras no hay reconocedor (el modelo no está descargado; ADR 0006). */
export const playable = (e: Exercise) => EXERCISES[e.kind] !== null && (!needsRecognizer(e) || recognizer() !== null);

/** Lo que se puede plantear con este paquete: además de tener pantalla, uno de escucha necesita el clip en el binario. */
export const playableWith = (audio: SentenceAudio) => (e: Exercise) => playable(e) && (!needsAudio(e) || audio.has(e.sentence));

/** Pinta el ejercicio con su componente; TypeScript no relaciona `kind` y props en un acceso dinámico, de ahí el cast. */
export function ExerciseView(props: ExerciseProps<Exercise["kind"]>) {
  return createElement(EXERCISES[props.exercise.kind] as ComponentType<ExerciseProps<Exercise["kind"]>>, props);
}

export type { ExerciseProps };
