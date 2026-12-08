---
name: eject-builder
description: "DESTRUCTIVO: Eliminar Builder OS del proyecto y dejar solo el software funcional. Activar cuando el usuario dice: quiero quitar Builder OS, eject, remover el template, limpiar el proyecto, o distribuir el codigo sin la fabrica. SIEMPRE confirmar antes de ejecutar."
allowed-tools: Read, Write, Edit, Bash
---

# Eject Builder OS

## ADVERTENCIA

Antes de ejecutar CUALQUIER accion, muestra este mensaje al usuario:

```
ADVERTENCIA: OPERACION DESTRUCTIVA

Este comando eliminara PERMANENTEMENTE:
- .claude/ completo (skills, design systems, AI templates, PRPs, memoria, hooks)
- .mcp.json (configuracion de MCPs)
- CLAUDE.md y GEMINI.md (system prompts)
- Referencias a "Builder OS" en el codigo

El proyecto quedara como una aplicacion Next.js generica,
lista para distribuir SIN las herramientas de desarrollo.

Esta accion es IRREVERSIBLE.
No podras usar update-builder despues de esto.

Para confirmar, escribe exactamente: EJECT
```

**ESPERA la respuesta del usuario.** Si no escribe exactamente `EJECT`, cancela la operacion.

---

## Proceso (solo si el usuario confirma)

### Paso 1: Limpiar referencias en codigo

**`src/app/page.tsx`**: cambia el titulo `Builder OS` por el nombre real de la app (tomalo de `BUSINESS_LOGIC.md` si existe; si no, pregunta).

**`src/app/layout.tsx`**: limpia la metadata:
```tsx
export const metadata: Metadata = {
  title: '[Nombre de la app]',
  description: '[Descripcion en una linea]',
}
```

**`package.json`**: cambia `"name": "builder-os-app"` por el slug de la app (`kebab-case`).

### Paso 2: Generar README.md basico

Reemplaza el README.md actual con uno generico:

```markdown
# [Nombre de la app]

Aplicacion web construida con Next.js 16 + Supabase.

## Tech Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS + shadcn/ui
- Supabase (Auth + Database)

## Quick Start

1. `npm install`
2. `cp .env.local.example .env.local` y completa las credenciales de Supabase
3. `npm run dev`

## Estructura

src/
├── app/          # Next.js App Router
├── features/     # Codigo organizado por funcionalidad
├── lib/          # Supabase clients, utils
└── shared/       # Codigo compartido

## Comandos

- `npm run dev` · `npm run build` · `npm run start` · `npm run lint` · `npm run typecheck`

## Deploy

`npm install -g vercel && vercel`
```

### Paso 3: Eliminar archivos de configuracion

```bash
rm -f .mcp.json CLAUDE.md GEMINI.md
rm -rf src/features/.template/
rm -f src/features/README.md src/shared/README.md
```

### Paso 4: Eliminar .claude/ (auto-destruccion)

Este es el ULTIMO paso porque este skill vive dentro de `.claude/`:

```bash
rm -rf .claude/
```

### Paso 5: Confirmar al usuario

```
Eject completado.

Eliminado:
- .claude/ (skills, design systems, AI templates, PRPs, memoria, hooks)
- .mcp.json, CLAUDE.md, GEMINI.md
- Templates y READMEs internos

Actualizado:
- src/app/page.tsx y layout.tsx (nombre real de la app)
- package.json (nombre real)
- README.md (documentacion basica)

Tu proyecto esta listo para distribuir. No queda rastro de Builder OS.
```

---

## Notas

1. **Este skill se auto-destruye**: despues de ejecutarlo no existe mas.
2. **No hay vuelta atras**: para recuperar Builder OS habria que volver a ejecutar el alias `builder` (y se perderia la memoria del proyecto).
3. **El codigo funcional NO se toca**: solo se eliminan herramientas de desarrollo.
