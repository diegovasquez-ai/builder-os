---
name: primer
description: "Cargar contexto completo del proyecto al inicio de una conversacion. Lee BUSINESS_LOGIC.md, estructura de features, estado de la BD, y configuracion actual. Activar cuando el agente no tiene contexto del proyecto o el usuario dice: que tenemos, donde estamos, dame contexto, resumeme el proyecto."
allowed-tools: Read, Grep, Glob, Bash
---

# Primer: Contexto Builder OS

Este proyecto fue creado con **Builder OS**, un template optimizado para desarrollo Agent-First. Al ejecutar este skill, el agente entiende inmediatamente que tiene disponible y como trabajar.

## Lo Que Ya Sabes (Builder OS DNA)

### Golden Path (Stack Fijo)
No hay decisiones tecnicas que tomar. El stack esta definido e instalado:

| Capa | Tecnologia | Notas |
|------|------------|-------|
| Framework | Next.js 16 + Turbopack | App Router, Server Components |
| UI | React 19 + TypeScript | Strict mode |
| Styling | Tailwind CSS 3.4 + shadcn/ui | Variables CSS en `globals.css`, `cn()` en `src/lib/utils.ts` |
| Backend | Supabase | Auth + PostgreSQL + Storage + RLS |
| IA | Vercel AI SDK v5 + OpenRouter | Requiere `OPENROUTER_API_KEY` |
| Validation | Zod | Schemas compartidos client/server |
| Estado | Zustand | Un store por feature en `features/*/store/` |

### Arquitectura Feature-First
```
src/
├── app/                    # Next.js App Router
│   ├── (auth)/            # Route group: paginas sin sidebar
│   ├── (main)/            # Route group: paginas con sidebar
│   └── api/               # API Routes
├── features/              # Todo colocalizado por feature
│   └── [feature-name]/
│       ├── components/    # UI de la feature
│       ├── services/      # Logica de negocio
│       ├── hooks/         # React hooks
│       ├── store/         # Zustand
│       └── types/         # TypeScript types + Zod
├── shared/                # Componentes, hooks y utils compartidos
└── lib/
    ├── supabase/          # Clients (client.ts, server.ts)
    └── utils.ts           # cn()
```

### MCPs Disponibles
Tienes 3 MCPs conectados. Usalos:

| MCP | Comandos Clave | Cuando Usar |
|-----|----------------|-------------|
| **Supabase** | `list_tables`, `execute_sql`, `apply_migration`, `get_logs` | SIEMPRE para BD. No uses CLI. |
| **Next.js DevTools** | `nextjs_index`, `nextjs_call`, `browser_eval` | Debug errores, ver estado del servidor |
| **Playwright** | `browser_navigate`, `browser_snapshot`, `browser_click` | Validacion visual, testing UI |

### Skills Disponibles (20)

| Grupo | Skills |
|-------|--------|
| Arranque | `primer` (este), `new-app` |
| Features | `add-login`, `add-roles`, `add-crud`, `add-payments`, `add-emails`, `add-mobile`, `website-3d`, `ai`, `supabase` |
| Metodo | `prp`, `bucle-agentico`, `playwright-cli` |
| Meta | `memory-manager`, `image-generation`, `autoresearch`, `skill-creator`, `update-builder`, `eject-builder` |

El arbol de decision completo (que skill para que peticion) esta en `CLAUDE.md`. Pre-requisitos: `add-roles`/`add-payments`/`add-emails`/`add-mobile` requieren `add-login`; `add-crud` requiere `add-roles`; `ai` e `image-generation` requieren `OPENROUTER_API_KEY`.

---

## Proceso de Contextualizacion

### 0. Cargar Memoria

Lee `.claude/memory/MEMORY.md`. Si tiene entradas, abre las de `project/` y `feedback/` antes de seguir.

### 1. Leer Identidad del Proyecto

Lee `BUSINESS_LOGIC.md` (si existe) y `CLAUDE.md`, y extrae:
- **Nombre del proyecto**
- **Problema que resuelve** (propuesta de valor)
- **Usuario target** (avatar)
- **Reglas de negocio especificas**

### 2. Mapear Estado de BD (via Supabase MCP)

Ejecuta `list_tables` para ver:
- Que tablas existen
- Cuantos registros tiene cada una
- Si RLS esta habilitado
- Relaciones entre tablas (foreign keys)

### 3. Escanear Features Implementadas

Revisa `src/app/` y `src/features/` para entender:
- Que paginas existen
- Que features estan construidas
- Que API endpoints hay

### 4. Entregar Resumen

```markdown
# [Nombre del Proyecto]

## Template
Builder OS 1.0 (Next.js 16 + Supabase + shadcn/ui)

## Proposito
[Que problema resuelve en 1-2 lineas]

## Estado Actual

### Base de Datos
| Tabla | Registros | RLS |
|-------|-----------|-----|
| ... | ... | SI/NO |

### Rutas Implementadas
- `/` -> [descripcion]
- `/dashboard` -> [descripcion]
- ...

### API Endpoints
- `POST /api/xxx` -> [que hace]
- ...

## MCPs Activos
SI Supabase | SI Next.js DevTools | SI Playwright

## Comandos
- `npm run dev` -> Desarrollo
- `npm run build` -> Build

## Listo para trabajar
En que te ayudo?
```

---

## Filosofia Builder OS

### El Humano Decide QUE, Tu Ejecutas COMO
- El humano define el problema de negocio
- Tu traduces a codigo usando el Golden Path
- No preguntas "que stack usar?" - ya esta decidido

### Velocidad = Inteligencia
- Turbopack permite 100 iteraciones en 30 segundos
- Usa Playwright para validar visualmente -> codigo -> screenshot -> iterar
- No planifiques de mas, ejecuta y ajusta

### MCPs son tus Sentidos
- **Supabase MCP** = Tu conexion a la BD (no uses CLI)
- **Next.js DevTools** = Tus ojos en errores/logs
- **Playwright** = Tu validacion visual

---

**Objetivo**: De 5-10 minutos de explicacion a 30 segundos de contexto automatico.

*Builder OS: Agent-First Development*
