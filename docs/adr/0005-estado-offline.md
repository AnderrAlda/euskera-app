# 0005. Estado y modo offline: registro de eventos y estado derivado puro

- **Estado:** aceptado, comprobado con prototipo (el modelo de datos). El transporte de sync depende del ADR 0002, que es provisional.
- **Fecha:** 2026-12-05

## Contexto

La app tiene que funcionar sin red: lecciones, racha, vidas, tienda y misiones. El progreso se sincroniza entre dispositivos. PRODUCT.md exige que lo practicado sin red cuente para el día en que se hizo, aunque se suba días después.

Guardar contadores (XP total, racha, monedas) en cada dispositivo y fusionarlos produce conflictos sin una respuesta correcta. Cambiar el modelo de estado con usuarios reales obliga a migrar su progreso. Por eso es difícil de revertir.

## Decisión

- **Registro:** el progreso es un registro de eventos que solo crece. Cada evento tiene un id único generado en el dispositivo y el día local (`day`) en que ocurrió. Nunca se modifica ni se borra, salvo al borrar la cuenta.
- **Estado derivado:** XP, racha, monedas, inventario, vidas, misiones y repetición espaciada son funciones puras de `packages/core` sobre el registro completo y el instante actual. La caché de la derivación es desechable.
- **Fusión:** fusionar dos dispositivos es la unión de eventos por id. Es conmutativa, asociativa e idempotente.
- **Gastos:** los gastos de monedas son el único invariante entre escritores (saldo mayor o igual que 0). Se procesan en un orden canónico, `(day, at, id)`: los ids son UUID v4 aleatorios, así que el instante `at` ordena dentro del día. Un gasto que dejaría el saldo negativo se anula: no concede el objeto y no descuenta. Todos los dispositivos y el servidor llegan al mismo resultado sin arbitraje.
- **Racha:** se calcula con los días locales de los eventos `lesson_done`, más los días cubiertos por un protector.
- **Cuenta de la racha:** el servidor no guarda una racha propia. Si la necesita (ligas, notificaciones), la deriva con el mismo código.

## Prueba

Prototipo desechable en [`evidencia/estado/proto.ts`](evidencia/estado/proto.ts). Se reejecuta con `node proto.ts` (ver [`evidencia/README.md`](evidencia/README.md)). Simula un móvil, una tablet y dos días de lecciones en el monte sin red que se suben el 5 de diciembre.

Resultado (medido):

1. **Convergencia:** con 1000 órdenes aleatorios y eventos duplicados, el estado derivado es idéntico en todos: `{"streak":5,"xp":50,"coins":250}`.
2. **Días sin red:** la racha vale 1 solo con lo subido a tiempo y 5 tras subir lo hecho en el monte.
3. **Saldo negativo:** dos dispositivos con 150 monedas gastan 100 cada uno sin red. Cada uno ve 50, pero al fusionar el saldo queda en -50. Es un fallo del diseño ingenuo.
4. **Anulación canónica:** con la anulación, el resultado es `{"coins":50,"granted":["shield"],"voided":["xp_boost"]}`, idéntico en 1000 órdenes.

## Alternativas

- **Servidor como autoridad de todo el estado.** Es simple de razonar, pero la app no funciona sin red, en contra de la visión.
- **CRDT genéricos (Automerge, Yjs).** Resuelven la fusión, pero añaden una dependencia pesada para un problema que una unión de conjuntos ya resuelve. No dan el invariante del saldo sin una regla propia.

## Consecuencias

- La interfaz debe explicar un gasto anulado ("este potenciador no se aplicó porque ya habías gastado esas monedas en otro dispositivo"). Es un caso raro.
- Derivar todo el registro cuesta tiempo lineal en el número de eventos. Con años de uso se guarda una instantánea derivada por mes. La instantánea es una optimización: siempre se puede recalcular.
- Las vidas dependen del instante actual (se regeneran con el tiempo). `derive` recibe `now` como argumento y no lee el reloj.
