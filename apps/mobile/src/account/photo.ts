// La foto de perfil propia (#133): una por usuario en el bucket privado `avatars`, `<uid>/avatar.jpg`
// (supabase/migrations/20261218000100_avatar_photo.sql). Se ve con una URL firmada: quien puede ver el perfil.
// Sin React Native: se prueba en Node.
import type { SupabaseClient } from "@supabase/supabase-js";

/** El valor de profiles.avatar que significa «uso mi foto». */
export const PHOTO = "argazkia";
const BUCKET = "avatars";
const TTL_S = 3600;

export const photoPath = (uid: string) => `${uid}/avatar.jpg`;

// URL firmadas ya pedidas: una lista de la liga no pide la misma foto en cada render.
const urls = new Map<string, { url: string; until: number }>();
export const forgetPhotoUrl = (uid: string) => void urls.delete(uid);

/** La URL de la foto, o null si no hay foto o no se puede ver (perfil oculto, sin sesión). */
export async function photoUrl(sb: SupabaseClient, uid: string): Promise<string | null> {
  const hit = urls.get(uid);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(photoPath(uid), TTL_S);
  if (error || !data) return null;
  urls.set(uid, { url: data.signedUrl, until: Date.now() + (TTL_S - 60) * 1000 });
  return data.signedUrl;
}

export async function uploadPhoto(sb: SupabaseClient, uid: string, jpeg: Uint8Array) {
  const { error } = await sb.storage.from(BUCKET).upload(photoPath(uid), jpeg, { contentType: "image/jpeg", upsert: true });
  forgetPhotoUrl(uid);
  if (error) throw error;
}

/** Borra la foto (si no hay, no pasa nada). Tiene que ir antes de delete_account, que se niega si queda. */
export async function removePhoto(sb: SupabaseClient, uid: string) {
  const { error } = await sb.storage.from(BUCKET).remove([photoPath(uid)]);
  forgetPhotoUrl(uid);
  if (error) throw error;
}

export const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
