# add-crud: codigo de referencia (entidad `customers`)

> Depende de: add-login, add-roles

Esta es la entidad de referencia. Para otra entidad, copiar la estructura y renombrar: `customers` → `<tabla>`, `Customer` → `<Entidad>`, `/customers` → `/<ruta>`, y cambiar los campos en el schema Zod, la migracion, el formulario y las columnas de la tabla. Todo lo demas (busqueda, orden, paginacion, soft delete, CSV, permisos) se mantiene.

## Archivos

### 1. `src/features/customers/types/index.ts`

```typescript
import { z } from 'zod'

export const CUSTOMER_STATUSES = ['lead', 'active', 'inactive'] as const
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number]

export const STATUS_LABEL: Record<CustomerStatus, string> = {
  lead: 'Prospecto',
  active: 'Activo',
  inactive: 'Inactivo',
}

export interface Customer {
  id: string
  organization_id: string
  name: string
  email: string | null
  phone: string | null
  status: CustomerStatus
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v)

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'Minimo 2 caracteres').max(120, 'Maximo 120 caracteres'),
  email: z.preprocess(emptyToNull, z.email('Email invalido').nullable()),
  phone: z.preprocess(emptyToNull, z.string().trim().max(30, 'Maximo 30 caracteres').nullable()),
  status: z.enum(CUSTOMER_STATUSES),
  notes: z.preprocess(emptyToNull, z.string().trim().max(1000, 'Maximo 1000 caracteres').nullable()),
})

export type CustomerInput = z.infer<typeof customerSchema>
export type CustomerField = keyof CustomerInput

export const SORTABLE_FIELDS = ['name', 'status', 'created_at', 'updated_at'] as const
export type SortField = (typeof SORTABLE_FIELDS)[number]

export const listParamsSchema = z.object({
  q: z.string().trim().max(100).default(''),
  status: z.enum(CUSTOMER_STATUSES).optional(),
  sort: z.enum(SORTABLE_FIELDS).default('created_at'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
})

export type ListParams = z.infer<typeof listParamsSchema>

export type SearchParams = Record<string, string | string[] | undefined>

/** Convierte los searchParams de Next (string | string[] | undefined) en ListParams validos. */
export function normalizeListParams(sp: SearchParams): ListParams {
  const first = (k: string) => {
    const v = sp[k]
    const s = Array.isArray(v) ? v[0] : v
    return s === '' ? undefined : s
  }
  const parsed = listParamsSchema.safeParse({
    q: first('q') ?? '',
    status: first('status'),
    sort: first('sort'),
    dir: first('dir'),
    page: first('page'),
    pageSize: first('pageSize'),
  })
  return parsed.success ? parsed.data : listParamsSchema.parse({})
}

/** Construye un href con los params actuales mas cambios. Resetea page si cambia el filtro. */
export function buildListHref(base: string, params: ListParams, patch: Partial<ListParams>): string {
  const next: ListParams = { ...params, ...patch }
  if (!('page' in patch)) next.page = 1
  const qs = new URLSearchParams()
  if (next.q) qs.set('q', next.q)
  if (next.status) qs.set('status', next.status)
  if (next.sort !== 'created_at') qs.set('sort', next.sort)
  if (next.dir !== 'desc') qs.set('dir', next.dir)
  if (next.page > 1) qs.set('page', String(next.page))
  if (next.pageSize !== 20) qs.set('pageSize', String(next.pageSize))
  const s = qs.toString()
  return s ? `${base}?${s}` : base
}
```

### 2. `src/features/customers/services/customers.ts`

```typescript
'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { requireOrgRole } from '@/features/organizations/services/access'
import { createClient } from '@/lib/supabase/server'
import {
  customerSchema,
  listParamsSchema,
  type Customer,
  type CustomerField,
  type CustomerInput,
  type ListParams,
} from '../types'

export interface CustomerFormState {
  error?: string
  fieldErrors?: Partial<Record<CustomerField, string>>
  values?: Partial<Record<CustomerField, string>>
}

export interface ActionState {
  error?: string
  success?: string
}

export interface PagedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  pageCount: number
}

const TABLE = 'customers'
const LIST_PATH = '/customers'

function rawValues(formData: FormData): Record<CustomerField, string> {
  const get = (k: CustomerField) => {
    const v = formData.get(k)
    return typeof v === 'string' ? v : ''
  }
  return { name: get('name'), email: get('email'), phone: get('phone'), status: get('status'), notes: get('notes') }
}

function fieldErrorsFrom(error: z.ZodError): Partial<Record<CustomerField, string>> {
  const out: Partial<Record<CustomerField, string>> = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if (typeof key === 'string' && !(key in out)) out[key as CustomerField] = issue.message
  }
  return out
}

function parseForm(formData: FormData): { data: CustomerInput } | { state: CustomerFormState } {
  const values = rawValues(formData)
  const parsed = customerSchema.safeParse(values)
  if (!parsed.success) {
    return { state: { error: 'Revisa los campos marcados', fieldErrors: fieldErrorsFrom(parsed.error), values } }
  }
  return { data: parsed.data }
}

export async function listCustomers(params: ListParams): Promise<PagedResult<Customer>> {
  const ctx = await requireOrgRole('viewer')
  const p = listParamsSchema.parse(params)
  const supabase = await createClient()
  const from = (p.page - 1) * p.pageSize

  let query = supabase
    .from(TABLE)
    .select('*', { count: 'exact' })
    .eq('organization_id', ctx.organization.id)
    .is('deleted_at', null)

  if (p.q) {
    // PostgREST usa coma como separador de filtros: la quitamos del termino
    const like = `%${p.q.replace(/[,()]/g, ' ')}%`
    query = query.or(`name.ilike.${like},email.ilike.${like},phone.ilike.${like}`)
  }
  if (p.status) query = query.eq('status', p.status)

  const { data, count, error } = await query
    .order(p.sort, { ascending: p.dir === 'asc' })
    .range(from, from + p.pageSize - 1)

  if (error) throw new Error(error.message)

  const total = count ?? 0
  return {
    items: (data ?? []) as Customer[],
    total,
    page: p.page,
    pageSize: p.pageSize,
    pageCount: Math.max(1, Math.ceil(total / p.pageSize)),
  }
}

export async function getCustomer(id: string): Promise<Customer | null> {
  const ctx = await requireOrgRole('viewer')
  if (!z.uuid().safeParse(id).success) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('id', id)
    .eq('organization_id', ctx.organization.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Customer | null) ?? null
}

export async function createCustomer(_prev: CustomerFormState, formData: FormData): Promise<CustomerFormState> {
  const ctx = await requireOrgRole('member')
  const parsed = parseForm(formData)
  if ('state' in parsed) return parsed.state

  const supabase = await createClient()
  const { error } = await supabase
    .from(TABLE)
    .insert({ ...parsed.data, organization_id: ctx.organization.id, created_by: ctx.userId })

  if (error) return { error: error.message, values: rawValues(formData) }

  revalidatePath(LIST_PATH)
  redirect(LIST_PATH)
}

export async function updateCustomer(
  id: string,
  _prev: CustomerFormState,
  formData: FormData
): Promise<CustomerFormState> {
  const ctx = await requireOrgRole('member')
  const parsed = parseForm(formData)
  if ('state' in parsed) return parsed.state

  const supabase = await createClient()
  const { error } = await supabase
    .from(TABLE)
    .update(parsed.data)
    .eq('id', id)
    .eq('organization_id', ctx.organization.id)
    .is('deleted_at', null)

  if (error) return { error: error.message, values: rawValues(formData) }

  revalidatePath(LIST_PATH)
  revalidatePath(`${LIST_PATH}/${id}`)
  redirect(LIST_PATH)
}

/** Soft delete: marca deleted_at. La policy de UPDATE exige rol admin cuando deleted_at cambia. */
export async function deleteCustomer(formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole('admin')
  const id = z.uuid().safeParse(formData.get('id'))
  if (!id.success) return { error: 'Id invalido' }

  const supabase = await createClient()
  const { error } = await supabase
    .from(TABLE)
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id.data)
    .eq('organization_id', ctx.organization.id)

  if (error) return { error: error.message }

  revalidatePath(LIST_PATH)
  return { success: 'Cliente eliminado' }
}

export async function listAllCustomersForExport(): Promise<Customer[]> {
  const ctx = await requireOrgRole('viewer')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('organization_id', ctx.organization.id)
    .is('deleted_at', null)
    .order('name')
  if (error) throw new Error(error.message)
  return (data ?? []) as Customer[]
}
```

### 3. `src/features/customers/services/csv.ts`

```typescript
import { STATUS_LABEL, type Customer } from '../types'

function cell(v: string | null | undefined): string {
  const s = v ?? ''
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function customersToCsv(rows: Customer[]): string {
  const header = ['Nombre', 'Email', 'Telefono', 'Estado', 'Notas', 'Creado']
  const lines = rows.map((c) =>
    [
      cell(c.name),
      cell(c.email),
      cell(c.phone),
      cell(STATUS_LABEL[c.status]),
      cell(c.notes),
      cell(new Date(c.created_at).toISOString().slice(0, 10)),
    ].join(',')
  )
  // BOM para que Excel abra UTF-8 con acentos
  return `﻿${[header.join(','), ...lines].join('\n')}`
}
```

### 4. `src/features/customers/components/StatusBadge.tsx`

```tsx
import { STATUS_LABEL, type CustomerStatus } from '../types'

const STYLE: Record<CustomerStatus, string> = {
  lead: 'bg-secondary text-secondary-foreground',
  active: 'bg-primary/10 text-primary',
  inactive: 'bg-muted text-muted-foreground',
}

export function StatusBadge({ status }: { status: CustomerStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  )
}
```

### 5. `src/features/customers/components/SearchInput.tsx`

```tsx
'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CUSTOMER_STATUSES, STATUS_LABEL } from '../types'

export function SearchInput() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [q, setQ] = useState(searchParams.get('q') ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function push(patch: Record<string, string>) {
    const next = new URLSearchParams(searchParams.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    next.delete('page')
    const s = next.toString()
    router.replace(s ? `${pathname}?${s}` : pathname)
  }

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if ((searchParams.get('q') ?? '') !== q) push({ q })
    }, 300)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  return (
    <div className="flex flex-wrap gap-2">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por nombre, email o telefono"
        aria-label="Buscar"
        className="min-w-64 flex-1 rounded-md border border-input px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
      />
      <select
        value={searchParams.get('status') ?? ''}
        onChange={(e) => push({ status: e.target.value })}
        aria-label="Filtrar por estado"
        className="rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
      >
        <option value="">Todos los estados</option>
        {CUSTOMER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
    </div>
  )
}
```

### 6. `src/features/customers/components/DeleteCustomerButton.tsx`

```tsx
'use client'

import { useState, useTransition } from 'react'
import { deleteCustomer } from '../services/customers'

export function DeleteCustomerButton({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function onDelete() {
    if (!confirm(`Eliminar a "${name}"? Se puede recuperar desde la base de datos.`)) return
    const fd = new FormData()
    fd.set('id', id)
    startTransition(async () => {
      const res = await deleteCustomer(fd)
      setError(res.error ?? null)
    })
  }

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={onDelete}
        disabled={pending}
        className="text-sm text-destructive hover:underline disabled:opacity-50"
      >
        {pending ? 'Eliminando...' : 'Eliminar'}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  )
}
```

### 7. `src/features/customers/components/Pagination.tsx`

```tsx
import Link from 'next/link'
import { buildListHref, type ListParams } from '../types'

interface PaginationProps {
  base: string
  params: ListParams
  page: number
  pageCount: number
  total: number
}

export function Pagination({ base, params, page, pageCount, total }: PaginationProps) {
  const linkClass = 'rounded-md border border-input px-3 py-1 text-sm hover:bg-muted'
  const disabledClass = 'rounded-md border border-input px-3 py-1 text-sm opacity-40'

  return (
    <nav className="flex items-center justify-between text-sm text-muted-foreground" aria-label="Paginacion">
      <span>
        {total} registro{total === 1 ? '' : 's'} · pagina {page} de {pageCount}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={buildListHref(base, params, { page: page - 1 })} className={linkClass}>
            Anterior
          </Link>
        ) : (
          <span className={disabledClass}>Anterior</span>
        )}
        {page < pageCount ? (
          <Link href={buildListHref(base, params, { page: page + 1 })} className={linkClass}>
            Siguiente
          </Link>
        ) : (
          <span className={disabledClass}>Siguiente</span>
        )}
      </div>
    </nav>
  )
}
```

### 8. `src/features/customers/components/CustomersTable.tsx`

```tsx
import Link from 'next/link'
import type { PagedResult } from '../services/customers'
import { buildListHref, type Customer, type ListParams, type SortField } from '../types'
import { DeleteCustomerButton } from './DeleteCustomerButton'
import { StatusBadge } from './StatusBadge'

interface CustomersTableProps {
  base: string
  result: PagedResult<Customer>
  params: ListParams
  canDelete: boolean
}

const COLUMNS: { field: SortField; label: string }[] = [
  { field: 'name', label: 'Nombre' },
  { field: 'status', label: 'Estado' },
  { field: 'created_at', label: 'Creado' },
]

export function CustomersTable({ base, result, params, canDelete }: CustomersTableProps) {
  function sortHref(field: SortField) {
    const dir = params.sort === field && params.dir === 'asc' ? 'desc' : 'asc'
    return buildListHref(base, params, { sort: field, dir })
  }

  if (result.items.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
        {params.q || params.status ? 'Sin resultados para ese filtro.' : 'Aun no hay clientes. Crea el primero.'}
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left text-muted-foreground">
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.field} className="px-4 py-2 font-medium">
                <Link href={sortHref(c.field)} className="hover:underline">
                  {c.label}
                  {params.sort === c.field ? (params.dir === 'asc' ? ' ↑' : ' ↓') : ''}
                </Link>
              </th>
            ))}
            <th className="px-4 py-2 font-medium">Contacto</th>
            <th className="px-4 py-2" />
          </tr>
        </thead>
        <tbody>
          {result.items.map((c) => (
            <tr key={c.id} className="border-t border-border hover:bg-muted/40">
              <td className="px-4 py-2 font-medium">
                <Link href={`${base}/${c.id}`} className="hover:underline">
                  {c.name}
                </Link>
              </td>
              <td className="px-4 py-2">
                <StatusBadge status={c.status} />
              </td>
              <td className="px-4 py-2 text-muted-foreground">
                {new Date(c.created_at).toLocaleDateString()}
              </td>
              <td className="px-4 py-2 text-muted-foreground">
                <div>{c.email ?? '—'}</div>
                {c.phone && <div>{c.phone}</div>}
              </td>
              <td className="px-4 py-2 text-right">
                <Link href={`${base}/${c.id}`} className="mr-3 text-primary hover:underline">
                  Editar
                </Link>
                {canDelete && <DeleteCustomerButton id={c.id} name={c.name} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

### 9. `src/features/customers/components/CustomerForm.tsx`

```tsx
'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import type { CustomerFormState } from '../services/customers'
import { CUSTOMER_STATUSES, STATUS_LABEL, type Customer, type CustomerField } from '../types'

type FormAction = (prev: CustomerFormState, formData: FormData) => Promise<CustomerFormState>

interface CustomerFormProps {
  action: FormAction
  customer?: Customer
  submitLabel: string
  cancelHref: string
}

const inputClass =
  'mt-1 block w-full rounded-md border border-input px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-ring'

interface FieldProps {
  name: CustomerField
  label: string
  error?: string
  children: React.ReactNode
}

/** Definido fuera del formulario: un componente creado dentro del render pierde estado en cada repintado. */
function Field({ name, label, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  )
}

export function CustomerForm({ action, customer, submitLabel, cancelHref }: CustomerFormProps) {
  const [state, formAction, pending] = useActionState(action, {})
  const errors = state.fieldErrors ?? {}

  function value(field: CustomerField): string {
    return state.values?.[field] ?? (customer?.[field] ?? '')
  }

  return (
    <form action={formAction} className="space-y-4">
      <Field name="name" label="Nombre *" error={errors.name}>
        <input id="name" name="name" required defaultValue={value('name')} className={inputClass} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="email" label="Email" error={errors.email}>
          <input id="email" name="email" type="email" defaultValue={value('email')} className={inputClass} />
        </Field>
        <Field name="phone" label="Telefono" error={errors.phone}>
          <input id="phone" name="phone" defaultValue={value('phone')} className={inputClass} />
        </Field>
      </div>

      <Field name="status" label="Estado" error={errors.status}>
        <select
          id="status"
          name="status"
          defaultValue={value('status') || 'lead'}
          className={`${inputClass} bg-background`}
        >
          {CUSTOMER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </Field>

      <Field name="notes" label="Notas" error={errors.notes}>
        <textarea id="notes" name="notes" rows={4} defaultValue={value('notes')} className={inputClass} />
      </Field>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {pending ? 'Guardando...' : submitLabel}
        </button>
        <Link href={cancelHref} className="rounded-md border border-input px-4 py-2 hover:bg-muted">
          Cancelar
        </Link>
      </div>
    </form>
  )
}
```

### 10. `src/features/customers/components/index.ts`

```typescript
export { CustomerForm } from './CustomerForm'
export { CustomersTable } from './CustomersTable'
export { DeleteCustomerButton } from './DeleteCustomerButton'
export { Pagination } from './Pagination'
export { SearchInput } from './SearchInput'
export { StatusBadge } from './StatusBadge'
```

### 11. `src/app/(main)/customers/page.tsx`

```tsx
import Link from 'next/link'
import { Suspense } from 'react'
import { CustomersTable, Pagination, SearchInput } from '@/features/customers/components'
import { listCustomers } from '@/features/customers/services/customers'
import { normalizeListParams, type SearchParams } from '@/features/customers/types'
import { requireOrgRole } from '@/features/organizations/services/access'
import { hasMinRole } from '@/features/organizations/types'

const BASE = '/customers'

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireOrgRole('viewer')
  const params = normalizeListParams(await searchParams)
  const result = await listCustomers(params)

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Clientes</h1>
        <div className="flex gap-2">
          <a
            href="/api/customers/export"
            className="rounded-md border border-input px-4 py-2 text-sm hover:bg-muted"
          >
            Exportar CSV
          </a>
          {hasMinRole(ctx.role, 'member') && (
            <Link
              href={`${BASE}/new`}
              className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
            >
              Nuevo cliente
            </Link>
          )}
        </div>
      </div>

      <Suspense>
        <SearchInput />
      </Suspense>

      <CustomersTable base={BASE} result={result} params={params} canDelete={hasMinRole(ctx.role, 'admin')} />

      <Pagination base={BASE} params={params} page={result.page} pageCount={result.pageCount} total={result.total} />
    </div>
  )
}
```

### 12. `src/app/(main)/customers/new/page.tsx`

```tsx
import { CustomerForm } from '@/features/customers/components'
import { createCustomer } from '@/features/customers/services/customers'
import { requireOrgRole } from '@/features/organizations/services/access'

export default async function NewCustomerPage() {
  await requireOrgRole('member')

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-8">
      <h1 className="text-2xl font-bold">Nuevo cliente</h1>
      <CustomerForm action={createCustomer} submitLabel="Crear cliente" cancelHref="/customers" />
    </div>
  )
}
```

### 13. `src/app/(main)/customers/[id]/page.tsx`

```tsx
import { notFound } from 'next/navigation'
import { CustomerForm } from '@/features/customers/components'
import { getCustomer, updateCustomer } from '@/features/customers/services/customers'
import { requireOrgRole } from '@/features/organizations/services/access'

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOrgRole('member')
  const { id } = await params
  const customer = await getCustomer(id)
  if (!customer) notFound()

  const action = updateCustomer.bind(null, customer.id)

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-8">
      <div>
        <h1 className="text-2xl font-bold">{customer.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Actualizado el {new Date(customer.updated_at).toLocaleString()}
        </p>
      </div>
      <CustomerForm action={action} customer={customer} submitLabel="Guardar cambios" cancelHref="/customers" />
    </div>
  )
}
```

### 14. `src/app/api/customers/export/route.ts`

```typescript
import { customersToCsv } from '@/features/customers/services/csv'
import { listAllCustomersForExport } from '@/features/customers/services/customers'

export async function GET() {
  const rows = await listAllCustomersForExport()
  const csv = customersToCsv(rows)
  const date = new Date().toISOString().slice(0, 10)

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="clientes-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
```

### 15. Migracion `customers` (aplicar con Supabase MCP `apply_migration`)

```sql
-- ============================================================
-- Entidad de referencia: customers. Requiere organizations (add-roles).
-- ============================================================

-- Trigger generico de updated_at (reutilizar en todas las tablas)
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end
$$;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  email text,
  phone text,
  status text not null default 'lead' check (status in ('lead', 'active', 'inactive')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index customers_org_active_idx on public.customers(organization_id, deleted_at);
create index customers_org_name_idx on public.customers(organization_id, name);

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

alter table public.customers enable row level security;

create policy "members read customers"
  on public.customers for select
  using (public.is_org_member(organization_id));

create policy "members create customers"
  on public.customers for insert
  with check (public.has_org_role(organization_id, 'member'));

-- Un member edita; marcar deleted_at (soft delete) exige admin.
create policy "members update customers"
  on public.customers for update
  using (public.has_org_role(organization_id, 'member'))
  with check (
    public.has_org_role(organization_id, 'member')
    and (deleted_at is null or public.has_org_role(organization_id, 'admin'))
  );

-- Borrado fisico solo admin (la app usa soft delete; esto es por si se limpia a mano)
create policy "admins delete customers"
  on public.customers for delete
  using (public.has_org_role(organization_id, 'admin'));
```
