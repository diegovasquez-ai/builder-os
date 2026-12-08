# Skills System — Builder OS

> Todo es un Skill. Hot reload. Auto-discovery. Zero config.

---

## Inventario (20 skills)

Todos son invocables por el usuario con `/nombre` y por Claude cuando la peticion encaja con su `description`. El arbol de decision vive en `CLAUDE.md`.

| Skill | Comando | Que hace | Pre-requisito |
|-------|---------|----------|---------------|
| `primer` | `/primer` | Cargar contexto del proyecto al inicio de sesion | — |
| `new-app` | `/new-app` | Entrevista de negocio → BUSINESS_LOGIC.md | — |
| `add-login` | `/add-login` | Auth Supabase: login, signup, reset, profiles, RLS, Google OAuth | — |
| `add-roles` | `/add-roles` | Organizaciones + roles (owner/admin/member/viewer), RLS por rol, miembros | add-login |
| `add-crud` | `/add-crud` | CRUD de una entidad: lista con busqueda/orden/paginacion, form Zod, soft delete, CSV | add-roles |
| `add-payments` | `/add-payments` | Pagos con Polar: checkout, webhooks, suscripciones | add-login |
| `add-emails` | `/add-emails` | Resend + React Email: templates, batch, unsubscribe | add-login |
| `add-mobile` | `/add-mobile` | PWA instalable + push notifications (iOS compatible) | add-login |
| `website-3d` | `/website-3d` | Landing cinematica scroll-driven + copy AIDA/PAS | — |
| `ai` | `/ai [template]` | 11 AI templates (chat, RAG, vision, tools, web-search...) | OPENROUTER_API_KEY |
| `supabase` | `/supabase` | Tablas, RLS, migraciones, queries, metricas, CRUD | — |
| `prp` | `/prp [feature]` | Product Requirements Proposal | — |
| `bucle-agentico` | `/bucle-agentico` | Features complejas por fases con mapeo de contexto real | PRP aprobado |
| `playwright-cli` | `/playwright-cli` | QA automatizado con browser real | app corriendo |
| `memory-manager` | `/memory-manager` | Memoria persistente en `.claude/memory/` | — |
| `image-generation` | `/image-generation` | Generar/editar imagenes con OpenRouter + Gemini | OPENROUTER_API_KEY |
| `autoresearch` | `/autoresearch [skill]` | Auto-optimizar un skill con evals binarias | — |
| `skill-creator` | `/skill-creator` | Crear skills nuevos | — |
| `update-builder` | `/update-builder` | Actualizar `.claude/` desde el template Builder OS | BUILDER_OS_HOME |
| `eject-builder` | `/eject-builder` | Remover Builder OS del proyecto (DESTRUCTIVO) | — |

---

## Estructura de un Skill

```
skill-name/
├── SKILL.md              # Requerido: frontmatter YAML + instrucciones
├── scripts/              # Opcional: codigo ejecutable (.py, .sh, .ts)
├── references/           # Opcional: docs de referencia (>5k palabras)
└── assets/               # Opcional: templates, imagenes, fonts
```

### Frontmatter YAML

```yaml
---
name: skill-name                    # Identificador (lowercase, hyphens, max 64 chars)
description: Que hace               # Claude usa esto para decidir cuando activarlo
argument-hint: "[argumento]"        # Hint en autocomplete (opcional)
user-invocable: false               # Solo Claude puede invocarlo (opcional)
disable-model-invocation: true      # Solo el usuario puede invocarlo (opcional)
allowed-tools: Read, Write, Bash    # Tools permitidos sin pedir permiso (opcional)
context: fork                       # Ejecuta en subagent aislado (opcional)
agent: Explore                      # Tipo de agente (opcional)
---
```

### Variables de Sustitucion

| Variable | Descripcion |
|----------|-------------|
| `$ARGUMENTS` | Todos los argumentos del usuario |
| `$ARGUMENTS[N]` o `$N` | Argumento por indice (0-based) |
| `${CLAUDE_SESSION_ID}` | ID de sesion actual |
| `${CLAUDE_SKILL_DIR}` | Directorio del skill |
| `` !`comando` `` | Inyeccion de contexto dinamico (ejecuta shell) |

### Progressive Disclosure

1. **Metadata** (~100 palabras): siempre en contexto (frontmatter)
2. **SKILL.md** (<5k palabras): cuando se activa
3. **Resources** (sin limite): bajo demanda (scripts/, references/, assets/)

---

## Memoria Persistente (.claude/memory/)

Builder OS guarda la memoria POR PROYECTO, dentro del repo, en vez de en `~/.claude/` (local, no versionada, no compartida).

- `.claude/memory/MEMORY.md` es el indice (max 200 lineas, se carga al inicio)
- Carpetas por tipo: `user/`, `feedback/`, `project/`, `reference/`
- Git-versioned: cada cambio es un commit que puedes revertir
- El skill `memory-manager` decide cuando consultar y cuando guardar
- Primera activacion: deshabilita la auto-memory de Claude Code en `.claude/settings.json`

---

## Recursos Compartidos

| Recurso | Path | Usado por |
|---------|------|-----------|
| PRP Template | `.claude/PRPs/prp-base.md` | `prp` |
| AI Templates | `.claude/skills/ai/references/` | `ai` |
| Design Systems | `.claude/design-systems/` | `new-app`, `website-3d`, cualquier UI |

---

## Crear un Nuevo Skill

```bash
/skill-creator            # guiado
# o manual:
mkdir .claude/skills/mi-skill && $EDITOR .claude/skills/mi-skill/SKILL.md
```

### Checklist

- [ ] SKILL.md con YAML frontmatter valido (`name` + `description`)
- [ ] `description` dice QUE hace y CUANDO activarlo (con frases que diria el usuario)
- [ ] Contenido <5k palabras, forma imperativa
- [ ] Scripts con `--help` y manejo de errores
- [ ] Docs >5k palabras van a `references/`
- [ ] Si el skill genera archivos de codigo: el codigo va en `references/codigo.md` con el formato `### N. \`ruta\`` + fence (o `Archivo: \`ruta\``), y `npm run verify:skills` pasa. Declara sus paquetes con una linea `npm install ...` en el SKILL.md: el verificador los instala.
- [ ] Agregado al arbol de decision y a la tabla de `CLAUDE.md`

---

*Builder OS: Todo es un Skill.*
