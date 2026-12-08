---
name: add-emails
description: |
  Integra sistema de correos transaccionales con Resend + React Email en tu proyecto Next.js + Supabase.
  Configura cliente, templates profesionales, batch sending y unsubscribe management.

  Usar cuando: "agrega emails", "add emails", "sistema de correos", "integra Resend",
  "email transaccional", "enviar correos", "email templates", "notificaciones por email",
  "welcome email", "correos automaticos", "mailer", "SMTP", "correo".

  Pre-requisito: /add-login (necesita profiles en Supabase).
  NO USAR para: push notifications (usar /add-mobile), email marketing masivo.
allowed-tools: Bash(npm *), Bash(npx *), Read, Write, Edit, Glob, Grep
---

# Add Emails — Resend + React Email

Correos transaccionales con Resend como proveedor y React Email para templates tipados.

**NO PREGUNTES. Ejecuta el Golden Path completo.** El codigo esta en `references/codigo.md`.

## Pre-requisitos

1. `/add-login` ejecutado. Verifica que exista la tabla `profiles` (Supabase MCP `list_tables`). Si no: "Ejecuta /add-login primero" y detente.
2. `npm install resend @react-email/components`

## Principios

- **Todo server-side.** La API key nunca llega al frontend; `sendEmail` se llama desde Server Actions, API routes o webhooks.
- **RFC 8058 unsubscribe.** Cada email lleva `List-Unsubscribe` + `List-Unsubscribe-Post` (one-click). Sin esto, los filtros de spam te castigan.
- **Batch con rate limit.** `sendBatchEmails`: 100 por lote, 1 s entre lotes.
- **Respeta `email_notifications_enabled`.** Antes de enviar no-criticos, filtra los perfiles que lo desactivaron.
- **Templates = componentes React** con estilos inline. `WelcomeEmail.tsx` es la base para copiar.

## Archivos (7)

| # | Path | Que es |
|---|------|--------|
| 0 | `src/lib/supabase/admin.ts` | Cliente service-role. **Crear solo si no existe** |
| 1 | `supabase/migrations/<timestamp>_add_emails.sql` | `profiles.email_notifications_enabled` |
| 2 | `src/lib/resend.ts` | Cliente Resend lazy + `EMAIL_FROM` + `SITE_URL` |
| 3 | `src/features/email/services/emailService.ts` | `sendEmail()` y `sendBatchEmails()` con headers de unsubscribe |
| 4 | `src/features/email/templates/WelcomeEmail.tsx` | Template de ejemplo (React Email) |
| 5 | `src/app/api/email/unsubscribe/route.ts` | GET (link) y POST (one-click) → desactiva notificaciones |
| 6 | `src/app/email-unsubscribed/page.tsx` | Confirmacion |

## Flujo de Ejecucion

1. Verificar pre-requisitos.
2. `npm install resend @react-email/components`
3. Leer `references/codigo.md` y crear los archivos.
4. Aplicar la migracion con Supabase MCP `apply_migration`.
5. `npm run typecheck`.
6. Mostrar el mensaje final.

## Mensaje Final

```
Sistema de emails integrado con Resend

Configura en .env.local:
  RESEND_API_KEY=re_xxx
  RESEND_FROM_NAME=Mi App
  RESEND_FROM_EMAIL=noreply@midominio.com
  NEXT_PUBLIC_SITE_URL=https://midominio.com
  SUPABASE_SERVICE_ROLE_KEY=eyJ...   (si no estaba ya)

Pasos siguientes:
  1. Cuenta en https://resend.com y verifica tu dominio (DNS)
  2. Copia la API key a .env.local
  3. Nuevos templates: copia WelcomeEmail.tsx

Ejemplo de uso (server-side):
  import { sendEmail } from '@/features/email/services/emailService';
  import WelcomeEmail from '@/features/email/templates/WelcomeEmail';

  await sendEmail({
    to: user.email,
    subject: 'Bienvenido',
    react: WelcomeEmail({ userName, appName: 'Mi App', loginUrl: `${SITE_URL}/login` }),
    userId: user.id, // genera el link de unsubscribe
  });
```
