# Builder OS

Template production-ready para crear aplicaciones SaaS con Claude Code. Filosofia Agent-First: tu dices que quieres, el agente construye todo.

Builder OS no es un proyecto: es la maquina que construye proyectos. Esta carpeta es la **fuente de verdad**; cada app nueva nace copiandola.

## Que incluye

- Next.js 16 (App Router) + React 19 + TypeScript strict
- Supabase (Auth + PostgreSQL + RLS) con clientes browser/server listos
- Tailwind CSS 3.4 + shadcn/ui configurado (`components.json`, variables CSS, `cn()`)
- Vercel AI SDK v5 + OpenRouter, Zod y Zustand ya instalados
- 20 skills de Claude Code (ver tabla)
- 11 AI templates, 5 design systems, sistema PRP
- Memoria persistente por proyecto (`.claude/memory/`, versionada en git)
- Auto-Blindaje: cada error se documenta para no repetirse

## Instalacion (una sola vez)

Agrega esto a tu `~/.bashrc` (o `~/.zshrc`), ajustando la ruta a donde tengas esta carpeta:

```bash
# === Builder OS ===
export BUILDER_OS_HOME="/c/Users/diieg/OneDrive/Escritorio/Proyectos vibe coding/SaaS Factory"
alias builder='tar -C "$BUILDER_OS_HOME" --exclude=.git --exclude=.github --exclude=node_modules --exclude=.next --exclude=.env.local --exclude=.mcp.json --exclude=.claude/logs --exclude=BUSINESS_LOGIC.md --exclude=tsconfig.tsbuildinfo --exclude=next-env.d.ts -cf - . | tar -xf - && echo "Builder OS aplicado en: $(pwd)"'
```

Luego `source ~/.bashrc` y comprueba con `type builder`.

> Se usa `tar` en vez de `cp -r` para no arrastrar `.git/`, `node_modules/` ni secretos al proyecto nuevo.

## Crear un proyecto nuevo

```bash
mkdir mi-app && cd mi-app
builder                          # copia el template
npm install
cp .env.local.example .env.local # pon tus credenciales de Supabase (y OpenRouter si usas IA)
cp .claude/example.mcp.json .mcp.json   # opcional: MCPs (project ref de Supabase)
npm run dev
claude .                         # y escribe: "quiero crear una app para..."
```

## Tech Stack (Golden Path)

| Capa | Tecnologia |
|------|------------|
| Framework | Next.js 16 + React 19 + TypeScript |
| Estilos | Tailwind CSS 3.4 + shadcn/ui |
| Backend | Supabase (Auth + PostgreSQL + RLS) |
| IA | Vercel AI SDK v5 + OpenRouter |
| Validacion | Zod |
| Estado | Zustand |
| Testing | Playwright (CLI + MCP) |
| Deploy | Vercel |

## Skills (20)

| Skill | Que hace |
|-------|----------|
| `/primer` | Carga el contexto del proyecto al inicio de sesion |
| `/new-app` | Entrevista de negocio → `BUSINESS_LOGIC.md` |
| `/add-login` | Auth completo: Email/Password + Google OAuth + profiles + RLS |
| `/add-roles` | Organizaciones + roles (owner/admin/member/viewer) con RLS, pantalla de miembros (requiere add-login) |
| `/add-crud` | CRUD de una entidad: tabla con busqueda/orden/paginacion, formulario, soft delete, CSV (requiere add-roles) |
| `/add-payments` | Pagos con Polar: checkout, webhooks, suscripciones (requiere add-login) |
| `/add-emails` | Emails transaccionales con Resend + React Email (requiere add-login) |
| `/add-mobile` | PWA instalable + notificaciones push (requiere add-login) |
| `/website-3d` | Landing cinematica con scroll-driven video + copy AIDA/PAS |
| `/ai [template]` | IA: chat, RAG, vision, tools, web-search, structured outputs, generative UI |
| `/supabase` | Tablas, RLS, migraciones, queries, metricas |
| `/prp [feature]` | Planificar una feature compleja antes de implementarla |
| `/bucle-agentico` | Implementar features complejas por fases |
| `/playwright-cli` | QA automatizado en browser real |
| `/memory-manager` | Memoria persistente del proyecto |
| `/image-generation` | Generar y editar imagenes (OpenRouter + Gemini) |
| `/autoresearch [skill]` | Auto-optimizar un skill con evals (patron Karpathy) |
| `/skill-creator` | Crear skills nuevos |
| `/update-builder` | Traer la ultima version de `.claude/` desde esta carpeta |
| `/eject-builder` | Quitar Builder OS y dejar solo la app (destructivo) |

Normalmente no necesitas invocarlos: el agente los activa segun lo que pidas. Ver `CLAUDE.md` para el arbol de decision.

## AI Templates

Bloques para construir features de IA con Vercel AI SDK v5 + OpenRouter (`.claude/skills/ai/references/`):

| Template | Que hace |
|----------|----------|
| setup-base | Provider OpenRouter + variables de entorno |
| chat | Chat streaming con `useChat` |
| action-stream | Agente transparente paso a paso |
| web-search | Busqueda con `:online` |
| historial | Persistencia de conversaciones en Supabase |
| vision | Analisis de imagenes |
| tools | Funciones/herramientas |
| rag | pgvector + embeddings |
| single-call | `generateText()` puntual |
| structured-outputs | `generateObject()` con Zod |
| generative-ui | El LLM decide que componente renderizar |

## Design Systems

En `.claude/design-systems/`. Pide uno al agente ("usa liquid-glass") y lo aplica:

- **Liquid Glass**: iOS-like, transparencias y blur
- **Gradient Mesh**: degradados fluidos (Stripe/Linear)
- **Neumorphism**: soft UI, sombras duales
- **Bento Grid**: grids asimetricos estilo Apple
- **Neobrutalism**: bordes duros, sombras solidas, color

## Sistema PRP

Contrato humano-IA antes de escribir codigo:

```
1. "Necesito [feature]"
2. /prp → el agente investiga y genera el PRP (.claude/PRPs/)
3. Lo revisas y apruebas
4. /bucle-agentico → ejecuta fase por fase
```

## Arquitectura Feature-First

```
src/
├── app/            # Next.js App Router: (auth)/ (main)/ globals.css layout.tsx
├── features/       # Una carpeta por funcionalidad: components/ hooks/ services/ store/ types/
├── lib/            # supabase/{client,server}.ts · utils.ts (cn)
└── shared/         # Reutilizable entre features
```

## Comandos

```bash
npm run dev          # Desarrollo con Turbopack
npm run build        # Build de produccion
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm run verify:skills # Compila el codigo de los skills add-* (references/codigo.md) con sus deps reales
```

## Calidad del template

Cada push a `main` corre en GitHub Actions: `typecheck`, `lint`, `build` y `verify:skills`. Este ultimo materializa el codigo de cada `references/codigo.md` (y el de los skills de los que depende) en una copia temporal del proyecto, instala las dependencias que el skill declara (`npm install ...` en su `SKILL.md`) y pasa `tsc`, `eslint` y `next build` con variables de entorno ficticias. Si editas un skill, correlo en local antes de pushear (`--no-build` para una pasada rapida).

## Deploy

```bash
npm install -g vercel
vercel
```

Variables en Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (y `OPENROUTER_API_KEY` si usas IA).

## Estructura de `.claude/`

```
.claude/
├── settings.json        # Hooks
├── example.mcp.json     # Plantilla de MCPs
├── hooks/               # Scripts en eventos de Claude Code
├── memory/              # Memoria persistente del proyecto
├── skills/              # 20 skills + SKILLS_README.md (como escribir uno)
├── PRPs/                # Product Requirements Proposals
└── design-systems/      # 5 sistemas de diseno
```

## Troubleshooting

- **Sin estilos**: `globals.css` debe usar `@tailwind base/components/utilities` (Tailwind 3.x), no `@import 'tailwindcss'` (v4).
- **Puerto ocupado**: Next toma el siguiente puerto libre automaticamente. Si no, `npx kill-port 3000`.
- **Errores de tipos raros**: `rm -rf .next && npm install && npm run typecheck`.

---

**Builder OS 1.0** | Agent-First. Todo es un Skill.
