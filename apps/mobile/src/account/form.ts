// Formulario de la cuenta (roadmap P41): validación del correo y del código, y los textos de error en castellano.
// Puro: no importa Supabase, para poder probarlo sin red.

/** Cifras del código que manda Supabase Auth (supabase/config.jsonc, auth.email.otp_length). */
export const CODE_LENGTH = 6;

export const cleanEmail = (raw: string) => raw.trim().toLowerCase();

// Basta con descartar lo que seguro no es un correo; el servidor tiene la última palabra.
export const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export const cleanCode = (raw: string) => raw.replace(/\D/g, "").slice(0, CODE_LENGTH);

export const isCode = (code: string) => new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code);

type AuthErrorLike = { code?: string; status?: number; name?: string };

/** Texto propio para cada error de Supabase Auth: el mensaje del servidor va en inglés y no se enseña. */
export function authErrorText(error: unknown): string {
  const { code, status, name } = (error ?? {}) as AuthErrorLike;
  if (code === "otp_expired") return "El código no es correcto o ha caducado. Revísalo o pide otro.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || status === 429)
    return "Has pedido demasiados códigos. Espera un poco y vuelve a intentarlo.";
  if (code === "email_address_invalid" || code === "validation_failed") return "Ese correo no es válido. Revísalo.";
  if (name === "AuthRetryableFetchError") return "No hay conexión. Comprueba la red y vuelve a intentarlo.";
  return "No se ha podido completar. Inténtalo de nuevo en un momento.";
}
