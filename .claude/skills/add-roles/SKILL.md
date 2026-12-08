---
name: add-roles
description: "Organizaciones + roles (owner/admin/member/viewer) con RLS por rol. Pantalla de miembros, invitacion por email, cambio de rol, RoleGate y requireOrgRole() para proteger paginas y acciones. Usar cuando: 'roles', 'permisos', 'perfiles de usuario', 'admin y vendedores', 'multiempresa', 'sucursales', 'equipos', 'quien puede ver que', 'invitar usuarios', 'organizaciones', 'tenant'. Pre-requisito: /add-login (usa profiles). Base de /add-crud."
allowed-tools: Read, Write, Edit, Bash
---

# Roles y Organizaciones

Toda app a medida para una empresa tiene usuarios con distintos permisos. Este skill deja la base: **organizacion → miembros → rol**, con la seguridad en la base de datos (RLS) y helpers para el servidor.

**NO preguntes. Ejecuta el Golden Path completo.** Una empresa = una organizacion. Si el cliente tiene sucursales o varias empresas, cada una es una organizacion y el usuario cambia entre ellas con `OrganizationSwitcher`.

El codigo de cada archivo esta en `references/codigo.md`. Leelo cuando llegues al paso 2.

---

## Contexto Tecnico (no negociable)

**Modelo:** `organizations` + `organization_members (organization_id, user_id, role)`. `role` es el enum `app_role`: `owner > admin > member > viewer`. El ranking vive en SQL (`role_rank()`) y en TS (`ROLE_RANK`); si agregas un rol, cambia los dos.

**Seguridad en 3 capas, de adentro hacia afuera:**
1. **RLS** con `is_org_member(org)` y `has_org_role(org, 'admin')`. Son `SECURITY DEFINER` para que las policies de `organization_members` no recursen sobre si mismas.
2. **`requireOrgRole('admin')`** en Server Components, Server Actions y Route Handlers. Redirige a `/login`, a `/onboarding/organization` o a `/dashboard?error=forbidden`.
3. **`<RoleGate min="admin">`** solo oculta UI. Nunca es la unica barrera.

**Organizacion activa:** cookie `active_org` (httpOnly). Si no existe o no pertenece, se usa la primera membresia. No se toca la tabla `profiles` de `add-login`.

**Invitaciones:** no hay emails ni links magicos. El usuario se registra primero (add-login) y un admin lo agrega por email con el RPC `invite_member_by_email`. Es lo que una empresa necesita el dia 1; si despues piden invitaciones por correo, se suma `add-emails`.

**Reglas que la BD impone solas (trigger `protect_owner_role`):** solo un owner asigna `owner`; una organizacion nunca queda sin owner.

---

## Archivos (12)

| # | Path | Que es |
|---|------|--------|
| 1 | `src/features/organizations/types/index.ts` | `Role`, `ROLE_RANK`, `hasMinRole`, schemas Zod, `slugify` |
| 2 | `src/features/organizations/services/access.ts` | `getActiveOrganization`, `requireOrgRole`, `getUserMemberships`, `getOrgMembers` |
| 3 | `src/features/organizations/services/organizations.ts` | Server Actions: `createOrganization`, `setActiveOrganization`, `inviteMember`, `updateMemberRole`, `removeMember` |
| 4 | `src/features/organizations/components/RoleGate.tsx` | Server Component que oculta children por rol |
| 5-8 | `src/features/organizations/components/{CreateOrganizationForm,InviteMemberForm,MembersTable,OrganizationSwitcher}.tsx` | UI client |
| 9 | `src/features/organizations/components/index.ts` | Barrel |
| 10 | `src/app/(main)/onboarding/organization/page.tsx` | Crear la primera organizacion |
| 11 | `src/app/(main)/settings/members/page.tsx` | Gestion de miembros (admin+) |
| 12 | Migracion SQL | enum, tablas, helpers, trigger, RPCs, RLS y **plantilla de policies para tablas de negocio** |

---

## Flujo de Ejecucion

1. Verificar pre-requisito: existe `src/features/auth/services/auth.ts` y la tabla `profiles` (Supabase MCP `list_tables`). Si no, correr `add-login` primero.
2. Leer `references/codigo.md` y crear los archivos 1-11 tal cual.
3. Aplicar la migracion (archivo 12) con `apply_migration`. Si el MCP no esta configurado, guardarla en `supabase/migrations/<timestamp>_organizations.sql` y decirle al usuario como aplicarla.
4. Agregar `<OrganizationSwitcher>` al layout de `(main)` solo si el proyecto es multiempresa (pasarle `getUserMemberships()` y el id activo).
5. `npm run typecheck`. Si falla, arregla antes de seguir.
6. Verificar con `playwright-cli`: registrarse → `/onboarding/organization` crea la org → `/settings/members` carga → un segundo usuario agregado como `viewer` es redirigido al abrir `/settings/members`.
7. Mostrar el mensaje final.

---

## Como proteger las tablas de negocio despues

Cada tabla nueva lleva `organization_id` y las 4 policies de la plantilla al final de la migracion (lectura: miembro; escritura: `member`; borrado: `admin`). `add-crud` ya lo hace asi. En el servidor, toda query filtra por `ctx.organization.id` ademas de RLS (defensa en profundidad y queries mas rapidas).

---

## Mensaje Final

```
Roles y organizaciones implementados.

Incluye:
- Roles: Propietario, Administrador, Miembro, Solo lectura (seguridad en la base de datos)
- Al registrarse, el usuario crea su organizacion y queda como Propietario
- Pantalla "Miembros" para agregar personas por email, cambiar su rol o quitarlas
- Un Propietario no puede quedarse sin reemplazo; solo un Propietario nombra otro
- Soporte para varias empresas/sucursales por usuario (selector de organizacion)

Siguiente paso tipico: /add-crud para la primera entidad del negocio (clientes, productos, pedidos...).
```
