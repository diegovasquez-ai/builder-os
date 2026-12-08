---
name: add-payments
description: |
  Integra sistema de pagos con Polar (Merchant of Record) en tu proyecto Next.js + Supabase.
  Crea checkout, webhooks, base de datos y frontend completo.

  Usar cuando: "agrega pagos", "add payments", "integra Polar", "quiero cobrar",
  "checkout", "suscripciones", "webhook", "sistema de cobros", "monetizar",
  "add billing", "cobrar por mi app", "pasarela de pagos", "polar".

  Pre-requisito: /add-login (necesita auth + profiles en Supabase).
  NO USAR para: Stripe directo, analytics de pagos, reportes de revenue.
allowed-tools: Bash(npm *), Bash(npx *), Read, Write, Edit, Glob, Grep
---

# Add Payments — Polar Integration

Polar es Merchant of Record: corre encima de Stripe, maneja impuestos, facturacion e IVA internacional. Tu solo recibes dinero; no necesitas empresa constituida.

**NO PREGUNTES. Ejecuta el Golden Path completo.** El codigo esta en `references/codigo.md`.

## Pre-requisitos

1. `/add-login` ejecutado. Verifica que exista `src/features/auth/services/auth.ts` **y** la tabla `profiles` (Supabase MCP `list_tables`). Si falta cualquiera: "Ejecuta /add-login primero" y detente.
2. `npm install @polar-sh/sdk@0.49` — **fija la 0.x**. El SDK v1 (dic 2026) cambio toda la API (clientes versionados por fecha, sin `new Polar`, sin `@polar-sh/sdk/webhooks`); el codigo de este skill esta verificado con `tsc` contra 0.49.0. Migrar a v1 es un cambio de skill, no de proyecto.

## Principios Criticos

- **El webhook es la fuente de verdad.** NUNCA confies en el frontend para validar pagos.
- **`subscription.active` = acceso.** NO des acceso en `checkout.updated`; ese evento solo vincula el checkout_id.
- **Idempotencia obligatoria.** El mismo webhook puede llegar varias veces: compara `current_period_end` antes de procesar.
- **Al cancelar, revoca solo si no hay otra suscripcion activa** del mismo usuario.
- **SIEMPRE `.trim()` en secrets.** Espacios invisibles rompen la verificacion de firma.
- **El SDK habla camelCase (`customerId`, `currentPeriodEnd: Date`); la BD snake_case.** La conversion vive solo en el webhook. Nunca leas `subscription.customer_id`: llega `undefined` sin error.
- **`supabaseAdmin` (service role) solo server-side.** Nunca lo importes desde un componente client.

## Archivos (7)

| # | Path | Que es |
|---|------|--------|
| 1 | `supabase/migrations/<timestamp>_add_payments.sql` | `profiles.has_access` + tabla `purchases` con RLS |
| 2 | `src/lib/polar.ts` | Cliente Polar (sandbox/production) + secrets con `.trim()` |
| 3 | `src/lib/supabase/admin.ts` | Cliente service-role. **Si ya existe, no lo sobreescribas** |
| 4 | `src/app/api/webhooks/polar/route.ts` | Webhook: valida firma, `subscription.active/canceled/revoked`, `checkout.updated` |
| 5 | `src/features/billing/actions/checkout.ts` | Server Action `createCheckout()` con `metadata.user_id` |
| 6 | `src/app/(auth)/checkout/page.tsx` | Boton que redirige a Polar |
| 7 | `src/app/(auth)/checkout/success/page.tsx` | Polling de `has_access` (10 intentos × 2 s) |

## Flujo de Ejecucion

1. Verificar pre-requisitos.
2. `npm install @polar-sh/sdk@0.49`
3. Leer `references/codigo.md` y crear los 7 archivos.
4. Aplicar la migracion con Supabase MCP `apply_migration` (o `npx supabase db push` si el usuario usa CLI).
5. `npm run typecheck`.
6. Mostrar el mensaje final.

## Mensaje Final

```
Sistema de pagos integrado con Polar

Configura en .env.local:
  POLAR_ACCESS_TOKEN=polar_at_xxx
  POLAR_PRODUCT_ID=xxx
  POLAR_WEBHOOK_SECRET=xxx
  POLAR_ENVIRONMENT=sandbox
  SUPABASE_SERVICE_ROLE_KEY=eyJ...   (Supabase > Settings > API; NUNCA al frontend)

Pasos siguientes:
  1. Cuenta en https://sandbox.polar.sh y crea un producto con precio de suscripcion
  2. Copia Product ID y Access Token a .env.local
  3. Webhook en Polar → URL: https://tudominio.com/api/webhooks/polar
     Eventos: checkout.updated, subscription.active, subscription.canceled, subscription.revoked
  4. Dev local: ngrok http 3000 y usa esa URL en el webhook
  5. Tarjeta de prueba: 4242 4242 4242 4242
  6. Produccion: POLAR_ENVIRONMENT=production y token de polar.sh
```
