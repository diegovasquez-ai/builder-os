---
name: add-login
description: "Inyectar sistema de autenticacion completo: login, signup, password reset, profiles, Google OAuth, y RLS. Activar cuando el usuario dice: necesito login, agregar registro, autenticacion, que los usuarios puedan entrar, crear cuentas, o proteger rutas."
allowed-tools: Read, Write, Edit, Bash
---

# Sistema de Autenticacion Completo

Inyecta autenticacion B2B production-ready con Supabase + Next.js 16.

**NO preguntes. Ejecuta el Golden Path completo.**

El codigo de cada archivo esta en `references/codigo.md`. Leelo cuando llegues al paso 2.

---

## Contexto Tecnico (no negociable)

**Next.js 16:** `proxy.ts` en root con funcion `proxy()` (no `middleware.ts`), Node.js runtime.

**Supabase SSR:** `@supabase/ssr` con `getAll()` / `setAll()` (NUNCA get/set/remove). En server SIEMPRE `getUser()`, NUNCA `getSession()`.

**Patron Profiles:** `auth.users` es privado. `public.profiles` guarda los datos del usuario; un trigger crea el perfil al signup. Los demas skills (`add-payments`, `add-emails`, `add-mobile`) dependen de esta tabla.

**Google OAuth:** built-in en Supabase, sin NextAuth. `signInWithOAuth({ provider: 'google' })` + callback en `/callback` que intercambia code por sesion. `access_type: 'offline'` + `prompt: 'consent'` para refresh tokens (habilita integrar Google Workspace despues).

**UI:** los componentes usan tokens shadcn (`bg-primary`, `border-input`, `text-muted-foreground`), asi cualquier design system los re-tematiza sin tocar codigo.

---

## Archivos (19)

| # | Path | Que es |
|---|------|--------|
| 1 | `proxy.ts` | Entry del proxy: delega a `updateSession` |
| 2 | `src/lib/supabase/proxy.ts` | Refresca sesion + protege `/dashboard`, redirige auth routes si ya hay user |
| 3 | `src/shared/types/database.ts` | Tipos `Profile` y `Database` |
| 4 | `src/features/auth/services/auth.ts` | Server Actions: `login`, `signup`, `signout`, `resetPassword`, `updatePassword`, `updateProfile` |
| 5 | `src/features/auth/hooks/useAuth.ts` | Hook client: `{ user, profile, loading }` con `onAuthStateChange` |
| 6-9 | `src/features/auth/components/{Login,Signup,ForgotPassword,UpdatePassword}Form.tsx` | Formularios client |
| 10 | `src/features/auth/components/index.ts` | Barrel |
| 11-15 | `src/app/(auth)/{login,signup,check-email,forgot-password,update-password}/page.tsx` | Paginas |
| 16 | `src/app/(auth)/callback/route.ts` | OAuth callback: `exchangeCodeForSession` |
| 17 | `src/features/auth/components/GoogleSignInButton.tsx` | Boton Google con `signInWithOAuth` |
| 18 | `src/features/auth/components/AuthDivider.tsx` | Separador "o" |
| 19 | Migracion SQL | Tabla `profiles` + RLS + trigger `handle_new_user` |

`src/lib/supabase/client.ts` y `server.ts` ya existen en el template: no los recrees.

---

## Flujo de Ejecucion

1. Verificar `@supabase/ssr` en `package.json` (ya viene en el template; si falta: `npm install @supabase/ssr`).
2. Leer `references/codigo.md` y crear los archivos 1-18 tal cual. Las paginas `login` y `signup` del template son placeholders: sobreescribelas.
3. Aplicar la migracion (archivo 19) con Supabase MCP `apply_migration`. Si el MCP no esta configurado, guardarla en `supabase/migrations/<timestamp>_profiles.sql` y decirle al usuario como aplicarla.
4. `npm run typecheck`. Si falla, arregla antes de seguir.
5. Mostrar el mensaje final.

---

## Mensaje Final

```
Auth implementado.

Incluye:
- Login/Signup con Email/Password y con Google OAuth
- Password reset completo
- Tabla profiles (full_name, avatar_url) creada por trigger al registrarse
- Hook useAuth() con user + profile
- Rutas protegidas (/dashboard) y callback OAuth (/callback)
- Action updateProfile()

Configurar:

1. Supabase > Settings > API → copia a .env.local:
   NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbG...
   NEXT_PUBLIC_SITE_URL=http://localhost:3000

2. Supabase > Authentication > URL Configuration:
   Site URL: http://localhost:3000
   Redirect URLs: http://localhost:3000/**

3. Google OAuth (opcional, puedes probar solo con email primero):
   a. Google Cloud Console > APIs & Services > Credentials > OAuth 2.0 Client ID (Web)
   b. Authorized redirect URI: https://TU_PROJECT_REF.supabase.co/auth/v1/callback
   c. Supabase > Authentication > Providers > Google: habilitar y pegar Client ID + Secret

4. npm run dev → /login
```
