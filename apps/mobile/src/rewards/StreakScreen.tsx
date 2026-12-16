// /racha (P34): el contador, el calendario del mes con los días practicados y los cubiertos por un protector,
// los protectores, la recuperación de una racha perdida y el club de racha larga.
import { buy, maxShields, RULES, type LocalDay } from "@euskera/core";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { loadReminder, practiceOf } from "../notify/reminder";
import { useProgress } from "../progress/ProgressProvider";
import { SocialFrame } from "../social/FriendsScreen";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { radius, space } from "../ui/tokens";
import { cuenta, nombres } from "../ui/nombres";
import { coinsText } from "./Chest";
import { monthGrid, monthName, monthOf, shiftMonth } from "./calendar";
import { dias } from "./DailyGoal";

const WEEK = ["L", "M", "X", "J", "V", "S", "D"];
const WEEK_NAMES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

export function StreakScreen() {
  const p = useProgress();
  const club = p.streak >= RULES.CLUB_DAYS;
  return (
    <SocialFrame title={nombres.racha}>
      <Text testID="streak-count" variant="heading">{`${dias(p.streak)} seguidos cumpliendo la meta`}</Text>
      <Text color="textMuted">{`Cuenta cada día que llegas a tu meta de ${cuenta.xp(p.goal)}. La cambias en los ajustes.`}</Text>
      <ReminderNote />
      <View style={styles.share}>
        <Button testID="share-streak" variant="secondary" label={`Compartir tu ${nombres.racha}`} onPress={() => router.push("/compartir?k=racha")} />
        <Button testID="share-year" variant="secondary" label="Tu año en euskera" onPress={() => router.push("/compartir?k=ano")} />
      </View>
      <Calendar today={p.today} practiced={p.practicedDays} covered={p.coveredDays} />
      <Card testID="streak-shields">
        <Text variant="heading" accessibilityRole="header">{nombres.protectorDeRacha}</Text>
        <Text>{`Tienes ${p.shields}; puedes llevar hasta ${maxShields(p.streak)}. Cada uno guarda tu ${nombres.racha} un día que no llegues a la meta; se usan solos.`}</Text>
      </Card>
      {p.streak === 0 && p.repairable > 0 && <Repair days={p.repairable} />}
      <Card testID="streak-club">
        <Text variant="heading" accessibilityRole="header">{`Club ${nombres.club}`}</Text>
        <Text testID="streak-club-status">
          {club
            ? `Estás dentro: llevas ${dias(p.streak)}. Puedes guardar hasta ${RULES.CLUB_MAX_SHIELDS} ${nombres.protectorDeRacha} en vez de ${RULES.MAX_SHIELDS}.`
            : `Desde ${dias(RULES.CLUB_DAYS)} de ${nombres.racha} entras en el club: puedes guardar ${RULES.CLUB_MAX_SHIELDS} ${nombres.protectorDeRacha} en vez de ${RULES.MAX_SHIELDS}. Te faltan ${dias(RULES.CLUB_DAYS - p.streak)}.`}
        </Text>
      </Card>
    </SocialFrame>
  );
}

/** A qué hora avisamos (P62): la habitual, si la hay; si no, la elegida. Sin recordatorio, nada. */
function ReminderNote() {
  const { events, today, streak, shields, practicedDays } = useProgress();
  const chosen = useMemo(() => loadReminder(), []);
  const usual = useMemo(() => practiceOf({ events, today, streak, shields, practicedDays }).usual, [events, today, streak, shields, practicedDays]);
  if (!chosen) return null;
  const { hour, minute } = usual ?? chosen;
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return (
    <Text testID="streak-reminder" color="textMuted">
      {usual
        ? `Te avisamos a las ${time}, la hora a la que sueles practicar.`
        : `Te avisamos a las ${time}, la hora que elegiste. Si practicas a otra hora varios días, el aviso se mueve con ella.`}
    </Text>
  );
}

function Repair({ days }: { days: number }) {
  const { coins, record } = useProgress();
  const price = RULES.PRICES.streak_repair;
  const busy = useRef(false); // un doble toque no debe registrar dos gastos
  const [saving, setSaving] = useState(false);
  async function repair() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await record(buy("streak_repair"));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <Card testID="streak-repair">
      <Text variant="heading" accessibilityRole="header">{`Recuperar tu ${nombres.racha}`}</Text>
      <Text>{`Los días sin practicar pasan. Tu ${nombres.racha} de ${dias(days)} aún se puede recuperar por ${coinsText(price)}.`}</Text>
      {coins < price && <Text testID="streak-repair-short" color="textMuted">{`Te faltan ${coinsText(price - coins)}: cada lección suma.`}</Text>}
      <Button testID="streak-repair-buy" label="Recuperar" disabled={coins < price || saving} onPress={repair} />
    </Card>
  );
}

function Calendar({ today, practiced, covered }: { today: LocalDay; practiced: ReadonlySet<LocalDay>; covered: ReadonlySet<LocalDay> }) {
  const { colors } = useTheme();
  const [month, setMonth] = useState(() => monthOf(today));
  const status = (d: LocalDay) => (practiced.has(d) ? "meta cumplida" : covered.has(d) ? "día guardado" : null);
  const grid = useMemo(() => monthGrid(month), [month]);
  const count = grid.flat().filter((d) => d && practiced.has(d)).length;
  return (
    <Card testID="streak-calendar">
      <View style={styles.monthBar}>
        <NavButton testID="calendar-prev" label="Mes anterior" text="‹" onPress={() => setMonth(shiftMonth(month, -1))} />
        <Text testID="calendar-month" variant="heading" accessibilityRole="header" style={styles.month}>{monthName(month)}</Text>
        <NavButton testID="calendar-next" label="Mes siguiente" text="›" onPress={() => setMonth(shiftMonth(month, 1))} disabled={month >= monthOf(today)} />
      </View>
      <Text testID="calendar-count" color="textMuted">{`${dias(count)} con la meta cumplida este mes`}</Text>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEK.map((w) => (
          <Text key={w} variant="caption" color="textMuted" style={styles.cell}>{w}</Text>
        ))}
      </View>
      <View role="list" aria-label={`Días de ${monthName(month)}`}>
      {grid.map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((d, j) => {
            if (!d) return <View key={j} style={styles.cell} aria-hidden />;
            const s = status(d);
            const done = practiced.has(d);
            return (
              <View
                key={d}
                testID={`day-${d}`}
                role="listitem"
                accessible
                accessibilityLabel={`${WEEK_NAMES[j]} ${Number(d.slice(8))}${s ? `, ${s}` : ""}${d === today ? ", hoy" : ""}`}
                style={[
                  styles.cell,
                  styles.day,
                  done && { backgroundColor: colors.success },
                  !done && s && { borderColor: colors.primary, borderWidth: 2 },
                  d === today && { borderColor: colors.text, borderWidth: 2 },
                ]}
              >
                <Text variant="caption" color={done ? "bg" : "text"}>{String(Number(d.slice(8)))}</Text>
                {s && <Text variant="caption" color={done ? "bg" : "primary"}>{done ? "✓" : "☂"}</Text>}
              </View>
            );
          })}
        </View>
      ))}
      </View>
      <Text variant="caption" color="textMuted">{`✓ meta cumplida · ☂ día guardado por un ${nombres.protectorDeRacha} o al recuperar tu ${nombres.racha}.`}</Text>
    </Card>
  );
}

function NavButton(p: { testID: string; label: string; text: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      testID={p.testID}
      accessibilityRole="button"
      accessibilityLabel={p.label}
      accessibilityState={{ disabled: !!p.disabled }}
      disabled={p.disabled}
      onPress={p.onPress}
      style={[styles.nav, p.disabled && { opacity: 0.4 }]}
    >
      <Text variant="heading">{p.text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  share: { gap: space.sm },
  // Con letra grande, la flecha de «Mes siguiente» baja a otra línea en vez de salirse de la tarjeta.
  monthBar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" },
  month: { flexShrink: 1, textAlign: "center" },
  nav: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row", gap: space.xs, marginTop: space.xs },
  cell: { flex: 1, alignItems: "center", textAlign: "center" },
  day: { minHeight: 44, justifyContent: "center", borderRadius: radius.sm, paddingVertical: space.xs },
});
