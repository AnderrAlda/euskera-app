import { describe, expect, it } from "vitest";
import { authErrorText, CODE_LENGTH, cleanCode, cleanEmail, isCode, isEmail } from "./form";

describe("correo", () => {
  it("quita espacios y pasa a minúsculas", () => {
    expect(cleanEmail("  Ane@Example.EUS ")).toBe("ane@example.eus");
  });
  it.each(["ane@example.eus", "a.b+c@sub.example.com"])("acepta %s", (e) => expect(isEmail(e)).toBe(true));
  it.each(["", "ane", "ane@", "@example.eus", "ane@example", "a ne@example.eus", "ane@@example.eus"])(
    "rechaza «%s»",
    (e) => expect(isEmail(e)).toBe(false),
  );
});

describe("código", () => {
  it("se queda solo con las cifras y como mucho las del código", () => {
    expect(cleanCode(" 12 34-56 ")).toBe("123456");
    expect(cleanCode("1234567")).toBe("123456");
  });
  it("solo vale con todas las cifras", () => {
    expect(CODE_LENGTH).toBe(6); // supabase/config.jsonc auth.email.otp_length
    expect(isCode("123456")).toBe(true);
    expect(isCode("12345")).toBe(false);
    expect(isCode("12345a")).toBe(false);
  });
});

describe("errores en castellano", () => {
  it("código caducado o incorrecto", () => {
    expect(authErrorText({ code: "otp_expired", message: "Token has expired or is invalid" })).toBe(
      "El código no es correcto o ha caducado. Revísalo o pide otro.",
    );
  });
  it("demasiados envíos", () => {
    expect(authErrorText({ code: "over_email_send_rate_limit", message: "x" })).toMatch(/Espera un poco/);
    expect(authErrorText({ code: "over_request_rate_limit", message: "x" })).toMatch(/Espera un poco/);
    expect(authErrorText({ status: 429, message: "x" })).toMatch(/Espera un poco/);
  });
  it("correo no válido", () => {
    expect(authErrorText({ code: "email_address_invalid", message: "x" })).toMatch(/correo no es válido/);
    expect(authErrorText({ code: "validation_failed", message: "x" })).toMatch(/correo no es válido/);
  });
  it("sin red", () => {
    expect(authErrorText({ name: "AuthRetryableFetchError", message: "Failed to fetch" })).toMatch(/conexión/);
  });
  it("cualquier otro error da un texto propio, nunca el mensaje en inglés del servidor", () => {
    const text = authErrorText({ code: "unexpected_failure", message: "Database error saving new user" });
    expect(text).toBe("No se ha podido completar. Inténtalo de nuevo en un momento.");
    expect(authErrorText(new Error("boom"))).toBe(text);
    expect(authErrorText(null)).toBe(text);
  });
});
