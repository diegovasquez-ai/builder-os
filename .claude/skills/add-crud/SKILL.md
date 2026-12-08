---
name: add-crud
description: "CRUD completo de una entidad de negocio (clientes, productos, pedidos, proveedores, tickets...): tabla con busqueda, filtro, orden y paginacion por URL; formulario crear/editar con validacion Zod y errores por campo; soft delete; exportar CSV; permisos por rol y RLS por organizacion. Usar cuando: 'necesito gestionar X', 'tabla de X', 'alta/baja/modificacion', 'listado de X', 'mantenedor', 'CRUD', 'ABM', 'ficha de cliente', 'maestro de productos', 'exportar a Excel'. Pre-requisitos: /add-login y /add-roles. NO USAR para: metricas o graficos (dashboard), importar datos masivos."
allowed-tools: Read, Write, Edit, Bash, Grep, Glob
---

# CRUD de Entidad de Negocio

El 60% de un ERP o CRM son pantallas de "listar, buscar, crear, editar, dar de baja, exportar". Este skill las genera con un patron unico para que todas las entidades del proyecto se vean y se comporten igual.

`references/codigo.md` contiene la **entidad de referencia `customers`** completa (15 archivos). Tu trabajo es **adaptarla** a la entidad que pide el usuario, no inventar otra estructura.

---

## Paso 0: Definir la entidad (1 pregunta, solo si falta)

Necesitas: nombre de la entidad (singular y plural, en espanol y en ingles para el codigo), campos con tipo y si son obligatorios, y cuales son los estados si los hay. Si el `BUSINESS_LOGIC.md` o el PRP ya lo dicen, no preguntes.

Ejemplo de respuesta suficiente: "Productos: nombre*, SKU*, precio*, stock, categoria (texto), activo/descontinuado".

---

## Contexto Tecnico (no negociable)

**Org-scoped siempre.** Toda tabla lleva `organization_id`, las 4 policies de la plantilla de `add-roles` y, en el servidor, cada query filtra por `ctx.organization.id` ademas de RLS.

**Estado en la URL, no en el cliente.** Busqueda, filtro, orden y pagina viven en `searchParams`. La pagina es un Server Component que lee `await searchParams` (en Next 16 es una `Promise`), valida con `listParamsSchema` y consulta. Resultado: links compartibles, boton atras funciona, cero estado duplicado.

**Formularios con `useActionState`.** El Server Action recibe `(prevState, formData)`, valida con Zod en el servidor y devuelve `{ fieldErrors, values }` para repintar el formulario con los errores por campo y lo que el usuario escribio. Para editar se usa `updateCustomer.bind(null, id)`.

**Soft delete.** `deleted_at` en vez de `DELETE`. La policy de UPDATE exige `admin` cuando `deleted_at` deja de ser null. Todas las queries filtran `.is('deleted_at', null)`.

**Orden solo por campos de la whitelist** (`SORTABLE_FIELDS`). Nunca pasar un `sort` del usuario directo a `.order()`.

**Busqueda:** `.or('name.ilike.%q%,email.ilike.%q%')`. La coma y los parentesis son sintaxis de PostgREST: el codigo los quita del termino.

**Archivos `'use server'` solo exportan funciones async** (y tipos). Constantes, helpers y schemas van en `types/` o en modulos sin esa directiva.

**UI con tokens shadcn** (`bg-primary`, `border-input`, `text-muted-foreground`) sin componentes externos, para que cualquier design system la re-tematice. Si el proyecto ya instalo componentes shadcn (`src/components/ui/`), puedes usarlos.

---

## Archivos de la referencia (15)

| # | Path | Que es |
|---|------|--------|
| 1 | `src/features/customers/types/index.ts` | `Customer`, `customerSchema`, `listParamsSchema`, `normalizeListParams`, `buildListHref` |
| 2 | `src/features/customers/services/customers.ts` | Server Actions: `listCustomers`, `getCustomer`, `createCustomer`, `updateCustomer`, `deleteCustomer`, `listAllCustomersForExport` |
| 3 | `src/features/customers/services/csv.ts` | `customersToCsv` (BOM para Excel) |
| 4-9 | `src/features/customers/components/{StatusBadge,SearchInput,DeleteCustomerButton,Pagination,CustomersTable,CustomerForm}.tsx` | UI |
| 10 | `src/features/customers/components/index.ts` | Barrel |
| 11-13 | `src/app/(main)/customers/{page,new/page,[id]/page}.tsx` | Listado, crear, editar |
| 14 | `src/app/api/customers/export/route.ts` | GET → CSV descargable |
| 15 | Migracion SQL | Tabla + `set_updated_at` + indices + RLS por organizacion |

---

## Flujo de Ejecucion

1. Verificar pre-requisitos: existe `src/features/organizations/services/access.ts` y la tabla `organizations` (MCP `list_tables`). Si no, correr `add-roles` (y antes `add-login`).
2. Leer `references/codigo.md` completo.
3. **Adaptar**: renombrar `customers/Customer/customer` → la entidad; reemplazar los campos en: schema Zod (1), migracion (15), `CustomerForm` (9), columnas de `CustomersTable` (8), `customersToCsv` (3), `SORTABLE_FIELDS` y la busqueda `.or(...)` (2). Si la entidad no tiene estados, quitar `status`, `StatusBadge` y el filtro del `SearchInput`.
4. Crear los archivos. Aplicar la migracion con `apply_migration` (o guardarla en `supabase/migrations/`).
5. Agregar el link a la entidad en la navegacion del layout `(main)` si existe.
6. `npm run typecheck`. Si falla, arregla antes de seguir.
7. Validar con `playwright-cli` (L3 minimo): crear registro → aparece en la lista; buscar por nombre → 1 resultado; editar → cambio persistido; eliminar como admin → desaparece; `?sort=name&dir=asc` ordena.
8. Mostrar el mensaje final.

---

## Mensaje Final

```
[Entidad] implementado.

Incluye:
- Listado con busqueda, filtro por estado, orden por columna y paginacion
- Crear y editar con validacion y mensajes de error por campo
- Eliminar (recuperable; solo Administradores)
- Exportar a CSV (abre en Excel)
- Permisos: Solo lectura ve, Miembros crean/editan, Administradores eliminan
- Cada empresa/organizacion ve solo sus propios datos

Ruta: /[ruta]
```
