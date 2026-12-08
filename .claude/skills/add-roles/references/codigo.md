# add-roles: codigo de los archivos

> Depende de: add-login

Cada seccion es un archivo. Crear tal cual, en orden. La migracion (ultima seccion) se aplica con Supabase MCP `apply_migration`.

## Archivos

### 1. `src/features/organizations/types/index.ts`

```typescript
import { z } from 'zod'

export const ROLES = ['owner', 'admin', 'member', 'viewer'] as const
export type Role = (typeof ROLES)[number]

/** Mayor numero = mas permisos. Debe coincidir con public.role_rank() en SQL. */
export const ROLE_RANK: Record<Role, number> = { owner: 4, admin: 3, member: 2, viewer: 1 }

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Propietario',
  admin: 'Administrador',
  member: 'Miembro',
  viewer: 'Solo lectura',
}

export function hasMinRole(role: Role, min: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[min]
}

export const roleSchema = z.enum(ROLES)

export interface Organization {
  id: string
  name: string
  slug: string
  created_at: string
}

export interface Membership {
  organization_id: string
  user_id: string
  role: Role
  created_at: string
}

export interface MembershipWithOrganization extends Membership {
  organization: Organization
}

export interface OrgMember {
  user_id: string
  role: Role
  email: string
  full_name: string | null
  created_at: string
}

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'Minimo 2 caracteres').max(80, 'Maximo 80 caracteres'),
})

export const inviteMemberSchema = z.object({
  email: z.email('Email invalido'),
  role: roleSchema,
})

export const updateRoleSchema = z.object({
  userId: z.uuid(),
  role: roleSchema,
})

export const removeMemberSchema = z.object({
  userId: z.uuid(),
})

export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48)
}
```

### 2. `src/features/organizations/services/access.ts`

```typescript
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  hasMinRole,
  type MembershipWithOrganization,
  type OrgMember,
  type Organization,
  type Role,
} from '../types'

export const ACTIVE_ORG_COOKIE = 'active_org'

export interface OrgContext {
  userId: string
  organization: Organization
  role: Role
}

/** Todas las organizaciones a las que pertenece el usuario actual (RLS filtra). */
export async function getUserMemberships(): Promise<MembershipWithOrganization[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('organization_members')
    .select('organization_id, user_id, role, created_at, organization:organizations(*)')
    .order('created_at')

  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as MembershipWithOrganization[]
}

/**
 * Organizacion activa: la de la cookie si el usuario pertenece a ella,
 * si no la primera membresia. null si no hay usuario o no pertenece a ninguna.
 */
export async function getActiveOrganization(): Promise<OrgContext | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const memberships = await getUserMemberships()
  if (memberships.length === 0) return null

  const cookieStore = await cookies()
  const preferred = cookieStore.get(ACTIVE_ORG_COOKIE)?.value
  const active = memberships.find((m) => m.organization_id === preferred) ?? memberships[0]

  return { userId: user.id, organization: active.organization, role: active.role }
}

/**
 * Para Server Components, Server Actions y Route Handlers.
 * Redirige si no hay sesion, si no hay organizacion o si el rol no alcanza.
 */
export async function requireOrgRole(min: Role = 'viewer'): Promise<OrgContext> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const ctx = await getActiveOrganization()
  if (!ctx) redirect('/onboarding/organization')
  if (!hasMinRole(ctx.role, min)) redirect('/dashboard?error=forbidden')

  return ctx
}

/** Miembros de una organizacion con email y nombre (via RPC, solo si eres miembro). */
export async function getOrgMembers(organizationId: string): Promise<OrgMember[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('org_members', { p_org: organizationId })
  if (error) throw new Error(error.message)
  return (data ?? []) as OrgMember[]
}
```

### 3. `src/features/organizations/services/organizations.ts`

```typescript
'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ACTIVE_ORG_COOKIE, getUserMemberships, requireOrgRole } from './access'
import {
  createOrganizationSchema,
  inviteMemberSchema,
  removeMemberSchema,
  slugify,
  updateRoleSchema,
  type Organization,
} from '../types'

export interface ActionState {
  error?: string
  success?: string
}

const ONE_YEAR = 60 * 60 * 24 * 365

async function setActiveOrgCookie(organizationId: string) {
  const cookieStore = await cookies()
  cookieStore.set(ACTIVE_ORG_COOKIE, organizationId, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: ONE_YEAR,
  })
}

export async function createOrganization(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = createOrganizationSchema.safeParse({ name: formData.get('name') })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Datos invalidos' }

  const supabase = await createClient()
  const base = slugify(parsed.data.name) || 'org'
  const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`

  const { data, error } = await supabase.rpc('create_organization', {
    p_name: parsed.data.name,
    p_slug: slug,
  })
  if (error) return { error: error.message }

  const org = data as Organization
  await setActiveOrgCookie(org.id)
  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function setActiveOrganization(organizationId: string): Promise<ActionState> {
  const memberships = await getUserMemberships()
  if (!memberships.some((m) => m.organization_id === organizationId)) {
    return { error: 'No perteneces a esa organizacion' }
  }
  await setActiveOrgCookie(organizationId)
  revalidatePath('/', 'layout')
  return { success: 'Organizacion cambiada' }
}

export async function inviteMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole('admin')
  const parsed = inviteMemberSchema.safeParse({
    email: formData.get('email'),
    role: formData.get('role'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Datos invalidos' }

  const supabase = await createClient()
  const { error } = await supabase.rpc('invite_member_by_email', {
    p_org: ctx.organization.id,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
  })

  if (error) {
    if (error.message.includes('user_not_found')) {
      return { error: 'Ese email no tiene cuenta. Pidele que se registre primero.' }
    }
    return { error: error.message }
  }

  revalidatePath('/settings/members')
  return { success: `${parsed.data.email} agregado como ${parsed.data.role}` }
}

export async function updateMemberRole(formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole('admin')
  const parsed = updateRoleSchema.safeParse({
    userId: formData.get('userId'),
    role: formData.get('role'),
  })
  if (!parsed.success) return { error: 'Datos invalidos' }

  const supabase = await createClient()
  const { error } = await supabase
    .from('organization_members')
    .update({ role: parsed.data.role })
    .eq('organization_id', ctx.organization.id)
    .eq('user_id', parsed.data.userId)

  if (error) return { error: error.message }
  revalidatePath('/settings/members')
  return { success: 'Rol actualizado' }
}

export async function removeMember(formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole('admin')
  const parsed = removeMemberSchema.safeParse({ userId: formData.get('userId') })
  if (!parsed.success) return { error: 'Datos invalidos' }
  if (parsed.data.userId === ctx.userId) return { error: 'No puedes quitarte a ti mismo' }

  const supabase = await createClient()
  const { error } = await supabase
    .from('organization_members')
    .delete()
    .eq('organization_id', ctx.organization.id)
    .eq('user_id', parsed.data.userId)

  if (error) return { error: error.message }
  revalidatePath('/settings/members')
  return { success: 'Miembro eliminado' }
}
```

### 4. `src/features/organizations/components/RoleGate.tsx`

```tsx
import type { ReactNode } from 'react'
import { getActiveOrganization } from '../services/access'
import { hasMinRole, type Role } from '../types'

interface RoleGateProps {
  min: Role
  children: ReactNode
  fallback?: ReactNode
}

/**
 * Server Component: muestra children solo si el rol activo alcanza `min`.
 * Es UX, no seguridad: la seguridad real esta en RLS y en requireOrgRole().
 */
export async function RoleGate({ min, children, fallback = null }: RoleGateProps) {
  const ctx = await getActiveOrganization()
  if (!ctx || !hasMinRole(ctx.role, min)) return <>{fallback}</>
  return <>{children}</>
}
```

### 5. `src/features/organizations/components/CreateOrganizationForm.tsx`

```tsx
'use client'

import { useActionState } from 'react'
import { createOrganization, type ActionState } from '../services/organizations'

const initialState: ActionState = {}

export function CreateOrganizationForm() {
  const [state, action, pending] = useActionState(createOrganization, initialState)

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="name" className="block text-sm font-medium">
          Nombre de la empresa
        </label>
        <input
          id="name"
          name="name"
          required
          minLength={2}
          maxLength={80}
          placeholder="Acme S.A."
          className="mt-1 block w-full rounded-md border border-input px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {pending ? 'Creando...' : 'Crear organizacion'}
      </button>
    </form>
  )
}
```

### 6. `src/features/organizations/components/InviteMemberForm.tsx`

```tsx
'use client'

import { useActionState } from 'react'
import { inviteMember, type ActionState } from '../services/organizations'
import { ROLE_LABEL, ROLES, type Role } from '../types'

const initialState: ActionState = {}

interface InviteMemberFormProps {
  /** Rol de quien invita: solo un owner puede asignar owner. */
  currentRole: Role
}

export function InviteMemberForm({ currentRole }: InviteMemberFormProps) {
  const [state, action, pending] = useActionState(inviteMember, initialState)
  const assignable = ROLES.filter((r) => r !== 'owner' || currentRole === 'owner')

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="min-w-64 flex-1">
        <label htmlFor="invite-email" className="block text-sm font-medium">
          Email del usuario
        </label>
        <input
          id="invite-email"
          name="email"
          type="email"
          required
          placeholder="persona@empresa.com"
          className="mt-1 block w-full rounded-md border border-input px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      <div>
        <label htmlFor="invite-role" className="block text-sm font-medium">
          Rol
        </label>
        <select
          id="invite-role"
          name="role"
          defaultValue="member"
          className="mt-1 block rounded-md border border-input bg-background px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {assignable.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {pending ? 'Agregando...' : 'Agregar'}
      </button>

      {state.error && <p className="w-full text-sm text-destructive">{state.error}</p>}
      {state.success && <p className="w-full text-sm text-muted-foreground">{state.success}</p>}
    </form>
  )
}
```

### 7. `src/features/organizations/components/MembersTable.tsx`

```tsx
'use client'

import { useState, useTransition } from 'react'
import { removeMember, updateMemberRole } from '../services/organizations'
import { ROLE_LABEL, ROLES, type OrgMember, type Role } from '../types'

interface MembersTableProps {
  members: OrgMember[]
  currentUserId: string
  currentRole: Role
}

export function MembersTable({ members, currentUserId, currentRole }: MembersTableProps) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const assignable = ROLES.filter((r) => r !== 'owner' || currentRole === 'owner')

  function changeRole(userId: string, role: Role) {
    const fd = new FormData()
    fd.set('userId', userId)
    fd.set('role', role)
    startTransition(async () => {
      const res = await updateMemberRole(fd)
      setError(res.error ?? null)
    })
  }

  function remove(userId: string, email: string) {
    if (!confirm(`Quitar a ${email} de la organizacion?`)) return
    const fd = new FormData()
    fd.set('userId', userId)
    startTransition(async () => {
      const res = await removeMember(fd)
      setError(res.error ?? null)
    })
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Usuario</th>
              <th className="px-4 py-2 font-medium">Rol</th>
              <th className="px-4 py-2 font-medium">Desde</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isSelf = m.user_id === currentUserId
              const locked = isSelf || (m.role === 'owner' && currentRole !== 'owner')
              return (
                <tr key={m.user_id} className="border-t border-border">
                  <td className="px-4 py-2">
                    <div className="font-medium">{m.full_name ?? m.email}</div>
                    {m.full_name && <div className="text-muted-foreground">{m.email}</div>}
                  </td>
                  <td className="px-4 py-2">
                    {locked ? (
                      <span>{ROLE_LABEL[m.role]}</span>
                    ) : (
                      <select
                        value={m.role}
                        disabled={pending}
                        onChange={(e) => changeRole(m.user_id, e.target.value as Role)}
                        className="rounded-md border border-input bg-background px-2 py-1"
                      >
                        {assignable.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {new Date(m.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {!locked && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => remove(m.user_id, m.email)}
                        className="text-destructive hover:underline disabled:opacity-50"
                      >
                        Quitar
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
```

### 8. `src/features/organizations/components/OrganizationSwitcher.tsx`

```tsx
'use client'

import { useTransition } from 'react'
import { setActiveOrganization } from '../services/organizations'
import type { MembershipWithOrganization } from '../types'

interface OrganizationSwitcherProps {
  memberships: MembershipWithOrganization[]
  activeId: string
}

/** Renderizar solo si el usuario pertenece a mas de una organizacion. */
export function OrganizationSwitcher({ memberships, activeId }: OrganizationSwitcherProps) {
  const [pending, startTransition] = useTransition()

  if (memberships.length < 2) return null

  return (
    <select
      value={activeId}
      disabled={pending}
      onChange={(e) => {
        const id = e.target.value
        startTransition(async () => {
          await setActiveOrganization(id)
        })
      }}
      aria-label="Organizacion activa"
      className="rounded-md border border-input bg-background px-2 py-1 text-sm"
    >
      {memberships.map((m) => (
        <option key={m.organization_id} value={m.organization_id}>
          {m.organization.name}
        </option>
      ))}
    </select>
  )
}
```

### 9. `src/features/organizations/components/index.ts`

```typescript
export { RoleGate } from './RoleGate'
export { CreateOrganizationForm } from './CreateOrganizationForm'
export { InviteMemberForm } from './InviteMemberForm'
export { MembersTable } from './MembersTable'
export { OrganizationSwitcher } from './OrganizationSwitcher'
```

### 10. `src/app/(main)/onboarding/organization/page.tsx`

```tsx
import { redirect } from 'next/navigation'
import { CreateOrganizationForm } from '@/features/organizations/components'
import { getActiveOrganization } from '@/features/organizations/services/access'
import { createClient } from '@/lib/supabase/server'

export default async function OnboardingOrganizationPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const ctx = await getActiveOrganization()
  if (ctx) redirect('/dashboard')

  return (
    <div className="mx-auto max-w-md space-y-6 p-8">
      <div>
        <h1 className="text-2xl font-bold">Crea tu organizacion</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seras el propietario. Despues podras invitar a tu equipo y asignar roles.
        </p>
      </div>
      <CreateOrganizationForm />
    </div>
  )
}
```

### 11. `src/app/(main)/settings/members/page.tsx`

```tsx
import { InviteMemberForm, MembersTable } from '@/features/organizations/components'
import { getOrgMembers, requireOrgRole } from '@/features/organizations/services/access'

export default async function MembersPage() {
  const ctx = await requireOrgRole('admin')
  const members = await getOrgMembers(ctx.organization.id)

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-8">
      <div>
        <h1 className="text-2xl font-bold">Miembros de {ctx.organization.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Los usuarios deben tener cuenta antes de poder ser agregados.
        </p>
      </div>

      <section className="rounded-md border border-border p-4">
        <h2 className="mb-3 text-sm font-medium">Agregar miembro</h2>
        <InviteMemberForm currentRole={ctx.role} />
      </section>

      <MembersTable members={members} currentUserId={ctx.userId} currentRole={ctx.role} />
    </div>
  )
}
```

### 12. Migracion `organizations` + `organization_members` (aplicar con Supabase MCP `apply_migration`)

```sql
-- ============================================================
-- Roles por organizacion. Requiere public.profiles (add-login).
-- ============================================================

create type public.app_role as enum ('owner', 'admin', 'member', 'viewer');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index organization_members_user_idx on public.organization_members(user_id);

-- ------------------------------------------------------------
-- Helpers. SECURITY DEFINER para que las policies no recursen
-- sobre organization_members. Mantener en sync con ROLE_RANK (TS).
-- ------------------------------------------------------------

create or replace function public.role_rank(r public.app_role)
returns int language sql immutable as $$
  select case r when 'owner' then 4 when 'admin' then 3 when 'member' then 2 else 1 end
$$;

create or replace function public.is_org_member(org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org and user_id = auth.uid()
  )
$$;

create or replace function public.has_org_role(org uuid, min_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org
      and user_id = auth.uid()
      and public.role_rank(role) >= public.role_rank(min_role)
  )
$$;

-- ------------------------------------------------------------
-- Proteccion de owners: solo un owner asigna owner; nunca se
-- queda una organizacion sin owner.
-- ------------------------------------------------------------

create or replace function public.protect_owner_role()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  org uuid := coalesce(new.organization_id, old.organization_id);
  owners int;
begin
  -- Primer miembro de la organizacion (creacion): se permite.
  if tg_op = 'INSERT' and not exists (
    select 1 from public.organization_members where organization_id = org
  ) then
    return new;
  end if;

  if tg_op in ('INSERT', 'UPDATE') and new.role = 'owner'
     and auth.uid() is not null and not public.has_org_role(org, 'owner') then
    raise exception 'only owners can assign the owner role';
  end if;

  if tg_op in ('UPDATE', 'DELETE') and old.role = 'owner' then
    select count(*) into owners
    from public.organization_members
    where organization_id = org and role = 'owner' and user_id <> old.user_id;
    if owners = 0 and (tg_op = 'DELETE' or new.role <> 'owner') then
      raise exception 'an organization must keep at least one owner';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

create trigger protect_owner_role
  before insert or update or delete on public.organization_members
  for each row execute function public.protect_owner_role();

-- ------------------------------------------------------------
-- RPCs usados por la app
-- ------------------------------------------------------------

create or replace function public.create_organization(p_name text, p_slug text)
returns public.organizations language plpgsql security definer set search_path = public as $$
declare
  org public.organizations;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.organizations (name, slug) values (p_name, p_slug) returning * into org;
  insert into public.organization_members (organization_id, user_id, role)
    values (org.id, auth.uid(), 'owner');
  return org;
end
$$;

create or replace function public.invite_member_by_email(p_org uuid, p_email text, p_role public.app_role)
returns void language plpgsql security definer set search_path = public as $$
declare
  target uuid;
begin
  if not public.has_org_role(p_org, 'admin') then
    raise exception 'forbidden';
  end if;
  if p_role = 'owner' and not public.has_org_role(p_org, 'owner') then
    raise exception 'only owners can assign the owner role';
  end if;
  select id into target from public.profiles where lower(email) = lower(p_email);
  if target is null then
    raise exception 'user_not_found';
  end if;
  insert into public.organization_members (organization_id, user_id, role)
    values (p_org, target, p_role)
  on conflict (organization_id, user_id) do update set role = excluded.role;
end
$$;

create or replace function public.org_members(p_org uuid)
returns table (user_id uuid, role public.app_role, email text, full_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.role, p.email, p.full_name, m.created_at
  from public.organization_members m
  join public.profiles p on p.id = m.user_id
  where m.organization_id = p_org and public.is_org_member(p_org)
  order by public.role_rank(m.role) desc, m.created_at
$$;

revoke execute on function public.create_organization(text, text) from anon;
revoke execute on function public.invite_member_by_email(uuid, text, public.app_role) from anon;
revoke execute on function public.org_members(uuid) from anon;

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;

create policy "members read their organizations"
  on public.organizations for select
  using (public.is_org_member(id));

create policy "admins update organization"
  on public.organizations for update
  using (public.has_org_role(id, 'admin'))
  with check (public.has_org_role(id, 'admin'));

create policy "owners delete organization"
  on public.organizations for delete
  using (public.has_org_role(id, 'owner'));

create policy "members read members"
  on public.organization_members for select
  using (public.is_org_member(organization_id));

create policy "admins manage members"
  on public.organization_members for all
  using (public.has_org_role(organization_id, 'admin'))
  with check (public.has_org_role(organization_id, 'admin'));

-- ------------------------------------------------------------
-- PLANTILLA para cualquier tabla de negocio (copiar en cada feature):
--
--   alter table public.<tabla> add column organization_id uuid not null
--     references public.organizations(id) on delete cascade;
--   create index on public.<tabla>(organization_id);
--   alter table public.<tabla> enable row level security;
--   create policy "members read"   on public.<tabla> for select using (public.is_org_member(organization_id));
--   create policy "members write"  on public.<tabla> for insert with check (public.has_org_role(organization_id, 'member'));
--   create policy "members update" on public.<tabla> for update using (public.has_org_role(organization_id, 'member'));
--   create policy "admins delete"  on public.<tabla> for delete using (public.has_org_role(organization_id, 'admin'));
-- ------------------------------------------------------------
```
