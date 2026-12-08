---
name: add-mobile
description: |
  Convierte tu Next.js en PWA instalable + sistema de notificaciones push completo.
  Service worker, manifest, VAPID keys, subscribe/unsubscribe, iOS compatibility.

  Usar cuando: "agrega PWA", "add PWA", "notificaciones push", "push notifications",
  "instalar en telefono", "app movil", "mobile", "service worker", "manifest",
  "hacer instalable", "notificaciones", "VAPID", "web push".

  Pre-requisito: /add-login (necesita profiles en Supabase).
  NO USAR para: emails (usar /add-emails), app nativa (React Native/Flutter).
allowed-tools: Bash(npm *), Bash(npx *), Bash(npx web-push *), Read, Write, Edit, Glob, Grep
---

# Add Mobile — PWA + Push Notifications

Web instalable con notificaciones push. Sin App Store, sin Google Play, sin pagar a Apple.

Este skill viene de 14 commits de debugging en produccion: los gotchas de iOS Safari ya estan resueltos en el codigo. **No los "mejores".**

**NO PREGUNTES. Ejecuta el Golden Path completo.** El codigo esta en `references/codigo.md`.

## Pre-requisitos

1. `/add-login` ejecutado. Verifica `src/features/auth/hooks/useAuth.ts` y la tabla `profiles` (Supabase MCP `list_tables`). Si falta: "Ejecuta /add-login primero" y detente.
2. `npm install web-push`

## Principios Criticos (cada uno costo un bug en produccion)

- **NO instales next-pwa, Serwist ni Workbox.** Rompen iOS. El SW es manual.
- **El Service Worker NUNCA intercepta `fetch`.** Solo push + limpieza de cache. Un fetch handler rompe la PWA en iOS Safari.
- **Registrar el SW con `window.location.origin`.** iOS rechaza redirects 307.
- **`<PWARegister />` DEBE estar en el layout.** Si se quita, todo deja de funcionar en silencio.
- **VAPID keys se generan UNA VEZ** (`npx web-push generate-vapid-keys`) y viven en `.env`. Regenerarlas invalida todas las suscripciones.
- **Apple falla en silencio.** Sus endpoints no devuelven `statusCode`; el send route borra suscripciones sin status.
- **`pushsubscriptionchange`** re-suscribe automaticamente cuando el browser invalida la suscripcion.

## Archivos (9)

| # | Path | Que es |
|---|------|--------|
| 0 | `src/lib/supabase/admin.ts` | Cliente service-role. **Crear solo si no existe** |
| 1 | `supabase/migrations/<timestamp>_add_push_notifications.sql` | Tablas `push_subscriptions` y `notifications` con RLS |
| 2 | `public/manifest.json` | Manifest PWA (ajusta nombre, colores e iconos de la app) |
| 3 | `public/sw.js` | Service worker: push, click, update, `pushsubscriptionchange`. SIN fetch |
| 4 | `src/shared/components/PWARegister.tsx` | Registra el SW, chequea updates cada 60 min |
| 5 | `src/features/notifications/hooks/usePushSubscription.ts` | `subscribe()` / `unsubscribe()` con conversion VAPID → Uint8Array |
| 6 | `src/features/notifications/components/PushNotificationPrompt.tsx` | Prompt no intrusivo (3 s, recordado en localStorage) |
| 7 | `src/app/api/notifications/subscribe/route.ts` | POST/DELETE suscripciones |
| 8 | `src/app/api/notifications/send/route.ts` | Envio con `web-push`, protegido por Bearer service-role, limpia invalidas |

Ademas: integrar en el layout (`<PWARegister />`, `<PushNotificationPrompt userId={user?.id} />`, `<link rel="manifest">` y meta tags de Apple). El bloque exacto esta al final de `references/codigo.md`.

## Flujo de Ejecucion

1. Verificar pre-requisitos.
2. `npm install web-push` y `npx web-push generate-vapid-keys` → mostrar las keys al usuario para `.env.local`.
3. Leer `references/codigo.md` y crear los archivos. Personalizar `manifest.json` con el nombre/colores de `BUSINESS_LOGIC.md` si existe.
4. Integrar `PWARegister`, `PushNotificationPrompt` y meta tags en el layout principal.
5. Aplicar la migracion con Supabase MCP `apply_migration`.
6. `npm run typecheck`.
7. Mostrar el mensaje final.

## Mensaje Final

```
PWA + Push Notifications integrados

Configura en .env.local (keys generadas arriba):
  NEXT_PUBLIC_VAPID_PUBLIC_KEY=xxx
  VAPID_PRIVATE_KEY=xxx
  VAPID_SUBJECT=mailto:tu@email.com
  SUPABASE_SERVICE_ROLE_KEY=eyJ...   (si no estaba ya)

Pendientes:
  1. Iconos en public/icons/ (72, 96, 128, 144, 192, 512 px). Puedo generarlos con /image-generation desde un 512x512.
  2. Revisa manifest.json (nombre, colores)
  3. Instalar: Chrome > menu > "Instalar app" | iOS Safari > Compartir > "Anadir a inicio"
  4. Probar push: POST /api/notifications/send con header Authorization: Bearer <SERVICE_ROLE_KEY>
     body: { "userId": "...", "notification": { "title": "Hola", "body": "Funciona", "data": { "url": "/dashboard" } } }
```
