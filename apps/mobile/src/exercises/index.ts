// Registro de ejercicios por `kind`. Es exhaustivo: un `kind` nuevo en el esquema no compila hasta tener entrada.
// `null` es un ejercicio que aún no tiene pantalla; la lección se lo salta (P16, P17 y P18 los traen).
import type { Exercise } from "@euskera/schema";
import { createElement, type ComponentType } from "react";
import { ChooseTranslation } from "./ChooseTranslation";
import { Translate } from "./Translate";
import type { ExerciseProps } from "./types";

type Registry = { [K in Exercise["kind"]]: ComponentType<ExerciseProps<K>> | null };

export const EXERCISES: Registry = {
  translate: Translate,
  choose_translation: ChooseTranslation,
  choose_image: null,
  match_pairs: null,
  fill_blank: null,
  complete_dialogue: null,
  listen_type: null,
  listen_choose: null,
  speak: null,
  say_image: null,
  read_answer: null,
};

export const playable = (e: Exercise) => EXERCISES[e.kind] !== null;

/** Pinta el ejercicio con su componente; TypeScript no relaciona `kind` y props en un acceso dinámico, de ahí el cast. */
export function renderExercise(exercise: Exercise, props: Omit<ExerciseProps<Exercise["kind"]>, "exercise">) {
  const View = EXERCISES[exercise.kind] as ComponentType<ExerciseProps<Exercise["kind"]>>;
  return createElement(View, { ...props, exercise });
}

export type { ExerciseProps };
