// Reportar un problema (P19): cualquier ejercicio se puede marcar como incorrecto y queda un evento `report`.
import { REPORT_MAX } from "@euskera/core";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { fontFamily, radius, space, type } from "../ui/tokens";

type Props = {
  reported: boolean;
  disabled: boolean;
  onSend: (text: string) => void;
};

export function Report({ reported, disabled, onSend }: Props) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  // La región viva anuncia la confirmación cuando el reporte queda en el registro.
  return (
    <View accessibilityLiveRegion="polite" aria-live="polite">
      {reported ? (
        <Text testID="reported" color="textMuted">
          Has reportado este ejercicio. Gracias, lo revisaremos.
        </Text>
      ) : !open ? (
        <Button
          testID="report"
          variant="secondary"
          label="Reportar un problema"
          onPress={() => setOpen(true)}
        />
      ) : (
        <Card testID="report-form">
          <View style={styles.form}>
            <Text variant="label">¿Qué está mal en este ejercicio?</Text>
            <TextInput
              testID="report-input"
              accessibilityLabel="Qué está mal en este ejercicio"
              value={text}
              onChangeText={setText}
              maxLength={REPORT_MAX}
              multiline
              autoFocus
              placeholder="Por ejemplo: mi respuesta también es correcta"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                type.body,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
            />
            <Button
              testID="report-send"
              label="Enviar"
              disabled={disabled || !text.trim()}
              onPress={() => onSend(text)}
            />
            <Button
              testID="report-cancel"
              variant="secondary"
              label="Cancelar"
              onPress={() => setOpen(false)}
            />
          </View>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  input: {
    minHeight: 88,
    fontFamily,
    borderWidth: 2,
    borderRadius: radius.md,
    padding: space.md,
    textAlignVertical: "top",
  },
});
