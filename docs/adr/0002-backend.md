# 0002. Backend: Supabase en región UE

- **Estado:** provisional
- **Fecha:** 2026-12-05

## Contexto

El backend guarda cuentas, la copia de los eventos de progreso, amigos, ligas semanales, duelos, reportes de contenido y el estado de la suscripción. Los usuarios están en la UE y aplica el RGPD (exportar y borrar datos). Las ligas son consultas de ranking por grupo y semana, que encajan bien en SQL. El contenido no vive en el backend: es un paquete estático en una CDN (ADR 0003).

## Decisión

- **Plataforma:** Supabase en región UE (Fráncfort o Irlanda). Usamos Postgres, Auth (correo, Apple, Google), RLS, Storage y Edge Functions.
- **Contenido:** los paquetes de contenido y su audio se sirven desde Storage o una CDN delante. Son archivos inmutables con la versión en la ruta.
- **Sync:** los eventos se suben con un upsert por `event_id`. RLS garantiza que cada usuario solo escribe sus propios eventos.
- **Ligas y anti-trampas:** las funciones edge calculan la XP semanal con `packages/core` a partir de los eventos, nunca a partir de totales que envía el cliente.
- **Suscripción:** RevenueCat notifica a una función edge por webhook.

## Alternativas

- **Firebase.** Firestore es cómodo para sincronizar, pero los rankings y agregados por semana son incómodos y caros. Además nos ata a un proveedor sin salida autoalojada.
- **Backend propio (Node y Postgres).** Da control total, pero hay que construir y operar autenticación, RLS y despliegue.

Supabase es Postgres estándar y se puede autoalojar. Si hiciera falta salir, migrar es mover SQL y no reescribir el modelo. Por eso la decisión es difícil de revertir solo en parte.

## Qué falta para cerrarla

No hay prototipo, y no se hará uno desechable. Se cierra cuando exista el proyecto de Supabase real (`supabase/`) y sus tests demuestren lo siguiente:

1. El upsert de 1000 eventos repetidos dos veces deja exactamente 1000 filas.
2. Una política RLS impide que un usuario escriba eventos de otro.
3. La consulta de liga para un grupo de 30 usuarios con un año de eventos responde en menos de 200 ms.
4. Borrar la cuenta elimina todos los datos personales en cascada.
