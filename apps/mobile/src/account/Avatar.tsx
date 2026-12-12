// El avatar de un perfil: la foto propia (#133) si la eligió y se puede ver, o el dibujo de la lista fija.
import { useEffect, useState } from "react";
import { Image, StyleSheet } from "react-native";
import { Text } from "../ui/Text";
import { supabase } from "./client";
import { AVATARS } from "./data";
import { PHOTO, photoUrl } from "./photo";

type Props = { id: string; avatar: string | null; size?: number; testID?: string };

export function Avatar({ id, avatar, size = 40, testID }: Props) {
  const url = usePhotoUrl(avatar === PHOTO ? id : null);
  if (avatar === PHOTO) {
    return url ? (
      <Image testID={testID} source={{ uri: url }} accessibilityLabel="Foto de perfil" style={[styles.photo, { width: size, height: size, borderRadius: size / 2 }]} />
    ) : null;
  }
  const a = AVATARS.find((x) => x.id === avatar);
  return a ? <Text testID={testID} variant={size >= 40 ? "title" : "body"} accessibilityLabel={a.label}>{a.emoji}</Text> : null;
}

/** La URL firmada de la foto de `uid` (null mientras llega, sin foto o sin permiso). `version` la vuelve a pedir. */
export function usePhotoUrl(uid: string | null, version = 0) {
  const [url, setUrl] = useState<{ uid: string; version: number; url: string | null } | null>(null);
  useEffect(() => {
    const sb = uid && supabase();
    if (!sb) return;
    let live = true;
    void photoUrl(sb, uid).then((u) => live && setUrl({ uid, version, url: u }));
    return () => {
      live = false;
    };
  }, [uid, version]);
  return url && url.uid === uid && url.version === version ? url.url : null;
}

const styles = StyleSheet.create({ photo: { resizeMode: "cover" } });
