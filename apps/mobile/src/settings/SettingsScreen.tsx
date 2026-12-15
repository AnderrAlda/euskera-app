// Ajustes (P20): sonido, vibración, tema y desactivar la escucha o el habla una hora o para siempre.
// Lo desactivado lo sustituye la lección siguiente por escritura (`writtenInstead` de @euskera/core).
import { useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { SocialFrame } from "../social/FriendsScreen";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { space } from "../ui/tokens";
import { offUntil, pauseFor, saveSettings, useSettings, type Pause, type Settings, type ThemeChoice } from "./settings";

const THEME_LABELS: Record<ThemeChoice, string> = { system: "El del teléfono", light: "Claro", dark: "Oscuro" };
const hhmm = (t: number) => new Date(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

export function SettingsScreen() {
  const settings = useSettings();
  const set = (patch: Partial<Settings>) => saveSettings({ ...settings, ...patch });
  return (
    <SocialFrame title="Ajustes">
      <Toggle
        testID="setting-sound"
        label="Sonido"
        text={settings.sound ? "Las frases en euskera suenan al aparecer." : "Las frases solo suenan si pulsas «Escuchar»."}
        value={settings.sound}
        onChange={(sound) => set({ sound })}
      />
      <Toggle
        testID="setting-vibration"
        label="Vibración"
        text={settings.vibration ? "El teléfono vibra un momento cuando fallas." : "Sin vibración."}
        value={settings.vibration}
        onChange={(vibration) => set({ vibration })}
      />
      <Choices
        testID="setting-theme"
        title="Tema"
        options={(Object.keys(THEME_LABELS) as ThemeChoice[]).map((t) => ({ id: t, label: THEME_LABELS[t] }))}
        selected={settings.theme}
        onChange={(theme) => set({ theme })}
      />
      <Skill testID="setting-listening" title="Ejercicios de escucha" pause={settings.listening} onChange={(listening) => set({ listening })} />
      <Skill testID="setting-speaking" title="Ejercicios de habla" pause={settings.speaking} onChange={(speaking) => set({ speaking })} />
    </SocialFrame>
  );
}

type PauseChoice = "on" | "hour" | "always";

function Skill(p: { testID: string; title: string; pause: Pause; onChange: (p: Pause) => void }) {
  // La hora se mira al pintar: al volver a la pantalla después de la hora, sale como activado.
  const [now] = useState(Date.now);
  const until = offUntil(p.pause, now);
  const selected: PauseChoice = until === null ? "on" : until === "always" ? "always" : "hour";
  const text =
    until === null
      ? "Activados."
      : `Desactivados ${until === "always" ? "hasta que los vuelvas a activar" : `hasta las ${hhmm(until)}`}. En su lugar, la lección trae ejercicios de escritura.`;
  return (
    <Choices
      testID={p.testID}
      title={p.title}
      text={text}
      options={[
        { id: "on", label: "Activados" },
        { id: "hour", label: "Desactivar una hora" },
        { id: "always", label: "Desactivar siempre" },
      ]}
      selected={selected}
      onChange={(c) => {
        const at = Date.now();
        p.onChange(c === "on" ? null : pauseFor(c, at));
      }}
    />
  );
}

function Choices<T extends string>(p: { testID: string; title: string; text?: string; options: { id: T; label: string }[]; selected: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">{p.title}</Text>
      <View role="radiogroup" aria-label={p.title} style={styles.list}>
        {p.options.map((o) => (
          <Card key={o.id} testID={`${p.testID}-${o.id}`} selected={p.selected === o.id} onPress={() => p.onChange(o.id)}>
            <Text variant="label">{o.label}</Text>
          </Card>
        ))}
      </View>
      {p.text && <Text testID={`${p.testID}-text`} color="textMuted" aria-live="polite">{p.text}</Text>}
    </View>
  );
}

function Toggle(p: { testID: string; label: string; value: boolean; text: string; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Card>
      <View style={styles.list}>
        <View style={styles.row}>
          <Text variant="heading" style={styles.flex}>{p.label}</Text>
          <Switch
            testID={p.testID}
            accessibilityLabel={p.label}
            value={p.value}
            onValueChange={p.onChange}
            trackColor={{ false: colors.track, true: colors.primary }}
          />
        </View>
        <Text testID={`${p.testID}-text`} color="textMuted">{p.text}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
});
