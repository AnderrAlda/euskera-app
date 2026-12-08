// Para los recorridos que empiezan en el camino: el onboarding ya está hecho (lo prueba onboarding.spec.ts).
import type { Page } from "@playwright/test";

export const skipOnboarding = (page: Page) =>
  page.addInitScript(() =>
    localStorage.setItem("euskera.onboarding.v1", JSON.stringify({ reason: "vivir", minutes: 5, level: "cero" })),
  );
