// /practica/<sesión> (smart, personal, errors, grammar-<módulo>): la sesión se genera al abrir y no cambia mientras se responde.
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePinnedPack } from "../../course/updates";
import { LessonScreen } from "../../lesson/LessonScreen";
import { isKey, MODES, MODULES, PRACTICE, practiceFor } from "../../practice/session";
import { useProgress } from "../../progress/ProgressProvider";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

export function generateStaticParams() {
  return [...MODES, ...MODULES].map((mode) => ({ mode }));
}

export default function Practica() {
  const { mode } = useLocalSearchParams<{ mode: string }>();
  const pack = usePinnedPack();
  const progress = useProgress();
  const [plan] = useState(() => (pack && isKey(mode) ? practiceFor(pack, progress, mode) : []));

  if (!pack || !isKey(mode) || plan.length === 0) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="practice-empty" variant="heading" accessibilityRole="alert">
          {isKey(mode) ? PRACTICE[mode].empty : "Esta práctica no existe."}
        </Text>
      </SafeAreaView>
    );
  }
  return <LessonScreen key={`${pack.version}/${mode}`} pack={pack} practice={plan} />;
}

const styles = StyleSheet.create({ center: { flex: 1, justifyContent: "center", padding: space.xl } });
