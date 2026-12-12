import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { forgetPhotoUrl, fromBase64, photoPath, photoUrl, removePhoto, uploadPhoto } from "./photo";

const UID = "a0000000-0000-0000-0000-000000000001";

function fakeStorage(fail = false) {
  const calls: unknown[][] = [];
  let n = 0;
  const err = fail ? { message: "red" } : null;
  const bucket = {
    upload: async (...a: unknown[]) => (calls.push(["upload", ...a]), { data: fail ? null : {}, error: err }),
    remove: async (...a: unknown[]) => (calls.push(["remove", ...a]), { data: fail ? null : [], error: err }),
    createSignedUrl: async (...a: unknown[]) => (calls.push(["sign", ...a]), fail ? { data: null, error: err } : { data: { signedUrl: `https://x/${++n}` }, error: null }),
  };
  const from = (b: string) => (calls.push(["from", b]), bucket);
  return { sb: { storage: { from } } as unknown as SupabaseClient, calls };
}

describe("foto de perfil", () => {
  beforeEach(() => forgetPhotoUrl(UID));

  it("una sola foto por usuario, en su carpeta", () => {
    expect(photoPath(UID)).toBe(`${UID}/avatar.jpg`);
  });

  it("sube en JPEG sobrescribiendo la anterior y olvida la URL firmada", async () => {
    const { sb, calls } = fakeStorage();
    expect(await photoUrl(sb, UID)).toBe("https://x/1");
    await uploadPhoto(sb, UID, new Uint8Array([1, 2]));
    expect(calls).toContainEqual(["from", "avatars"]);
    expect(calls).toContainEqual(["upload", `${UID}/avatar.jpg`, new Uint8Array([1, 2]), { contentType: "image/jpeg", upsert: true }]);
    expect(await photoUrl(sb, UID)).toBe("https://x/2");
  });

  it("reutiliza la URL firmada mientras vale", async () => {
    const { sb, calls } = fakeStorage();
    await photoUrl(sb, UID);
    await photoUrl(sb, UID);
    expect(calls.filter((c) => c[0] === "sign")).toHaveLength(1);
  });

  it("sin foto o sin permiso, no hay URL", async () => {
    expect(await photoUrl(fakeStorage(true).sb, UID)).toBeNull();
  });

  it("borrar la foto falla si falla Storage (así no se borra la cuenta con la foto dentro)", async () => {
    const ok = fakeStorage();
    await removePhoto(ok.sb, UID);
    expect(ok.calls).toContainEqual(["remove", [`${UID}/avatar.jpg`]]);
    await expect(removePhoto(fakeStorage(true).sb, UID)).rejects.toBeTruthy();
    await expect(uploadPhoto(fakeStorage(true).sb, UID, new Uint8Array())).rejects.toBeTruthy();
  });

  it("decodifica el base64 del manipulador", () => {
    expect(fromBase64("AQL/")).toEqual(new Uint8Array([1, 2, 255]));
  });
});
