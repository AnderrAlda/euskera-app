// Centro de ayuda (roadmap P82): preguntas frecuentes y un formulario de contacto.
// El mensaje es un evento `report` con su tema (supportEvent): sube con la sincronización (P42) y el trigger de P47
// lo copia a public.reports, donde los fallos de contenido se convierten en reglas del validador (docs/reportes.md).
import { REPORT_MAX, supportEvent, type ReportTopic } from "@euskera/core";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Field } from "../account/Field";
import { useAccount } from "../account/useAccount";
import { useProgress } from "../progress/ProgressProvider";
import { SocialFrame } from "../social/FriendsScreen";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { radius, space } from "../ui/tokens";
import { FAQ, TOPICS, type Faq } from "./faq";

export function HelpScreen() {
  return (
    <SocialFrame title="Ayuda">
      <Text variant="heading" accessibilityRole="header">Preguntas frecuentes</Text>
      <View style={styles.list}>
        {FAQ.map((f) => (
          <Question key={f.id} faq={f} />
        ))}
      </View>
      <Contact />
    </SocialFrame>
  );
}

function Question({ faq }: { faq: Faq }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.question, { borderColor: colors.border }]}>
      <Pressable
        testID={`faq-${faq.id}`}
        accessibilityRole="button"
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
          styles.questionButton,
          pressed && { opacity: 0.8 },
          focused && { outlineColor: colors.focus, outlineWidth: 3, outlineStyle: "solid", outlineOffset: 2 },
        ]}
      >
        <Text variant="label" style={styles.flex}>{faq.q}</Text>
        <Text variant="label" color="primary" aria-hidden>{open ? "−" : "+"}</Text>
      </Pressable>
      {open && <Text testID={`faq-${faq.id}-answer`}>{faq.a}</Text>}
    </View>
  );
}

function Contact() {
  const { colors } = useTheme();
  const progress = useProgress();
  const account = useAccount();
  const [topic, setTopic] = useState<ReportTopic>("contenido");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const busy = useRef(false); // contra el doble toque antes de que se pinte «sending»: un mensaje, un evento

  const send = async () => {
    if (busy.current || !text.trim()) return;
    busy.current = true;
    setStatus("sending");
    try {
      await progress.record(supportEvent(topic, text));
      setText("");
      setStatus("sent");
    } catch {
      setStatus("error");
    } finally {
      busy.current = false;
    }
  };

  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">Escríbenos</Text>
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {status === "sent" && (
          <Text testID="help-sent">
            {account.status === "signed-in"
              ? "Enviado (si no tienes conexión, saldrá cuando vuelva). Lo leerá una persona del equipo; si es un fallo del curso, lo corregiremos para todos."
              : "Guardado. Lo enviaremos en cuanto entres en tu cuenta."}
          </Text>
        )}
        {status === "error" && <Text testID="help-error">No se ha podido guardar. Vuelve a intentarlo.</Text>}
      </View>
      <Text variant="label" nativeID="help-topic">¿De qué se trata?</Text>
      <View role="radiogroup" aria-labelledby="help-topic" style={styles.list}>
        {TOPICS.map((t) => (
          <Card key={t.value} testID={`topic-${t.value}`} selected={topic === t.value} onPress={() => setTopic(t.value)}>
            <Text variant="label">{t.title}</Text>
            <Text variant="caption" color="textMuted">{t.hint}</Text>
          </Card>
        ))}
      </View>
      <Field
        testID="help-input"
        accessibilityLabel="Tu mensaje"
        value={text}
        onChangeText={(t) => (setText(t), setStatus("idle"))}
        maxLength={REPORT_MAX}
        multiline
        autoCorrect
        placeholder={topic === "contenido" ? "Qué lección, qué frase y qué crees que está mal" : "Cuéntanos"}
        style={[styles.input, { borderColor: colors.border }]}
      />
      <Button testID="help-send" label="Enviar" disabled={!text.trim() || status === "sending"} onPress={() => void send()} />
      {account.status === "signed-out" && (
        <View style={styles.list}>
          <Text testID="help-needs-account" color="textMuted">
            Para que nos llegue necesitas una cuenta: hasta entonces se queda guardado en este móvil.
          </Text>
          <Button testID="open-account" label="Crear cuenta o entrar" variant="secondary" onPress={() => router.push("/cuenta")} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: space.md },
  question: { borderBottomWidth: 1, paddingBottom: space.md, gap: space.sm },
  questionButton: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md, borderRadius: radius.md },
  input: { minHeight: 120, textAlignVertical: "top" },
});
