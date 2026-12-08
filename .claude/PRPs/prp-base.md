# Sistema PRP (Product Requirements Proposal)

> **Los Blueprints de la Fábrica** - Contrato humano-IA antes de escribir código

---

## 🏭 Qué es un PRP (Analogía Tesla Factory)

Un PRP es el **blueprint de una pieza de la fábrica**. Define QUÉ construir antes de escribir una sola línea de código.

| Sección | Propósito | Responsable |
|---------|-----------|-------------|
| **Objetivo** | Qué se construye (estado final) | Humano define |
| **Por Qué** | Valor de negocio | Humano define |
| **Qué** | Comportamiento + criterios de éxito observables | Humano + IA |
| **Contexto** | Docs, referencias, código existente | IA investiga |
| **Blueprint** | Fases de implementación (sin subtareas) | IA genera |
| **Validación** | Cómo se demuestra cada criterio (L1 código, L2 build, L3 browser) | IA genera, IA ejecuta |
| **Aprendizajes** | Self-Annealing - errores y fixes | IA actualiza |

---

## 🔄 Flujo de Trabajo

```
1. Humano: "Necesito [feature]"
2. IA: Investiga contexto y viabilidad
3. IA: Genera PRP-XXX-nombre.md usando este template
4. Humano: Revisa y aprueba
5. IA: Ejecuta Blueprint fase por fase (skill `/bucle-agentico`)
6. IA: Corre la Validación L1 → L2 → L3 (skill `/playwright-cli`) y enlaza el reporte
7. IA: Documenta aprendizajes en el PRP (Self-Annealing) y lo marca `COMPLETADO`
```

---

## 📝 Nomenclatura

- Archivos: `PRP-[NUMERO]-[descripcion-kebab].md`
- Estados: `PENDIENTE` → `APROBADO` → `EN PROGRESO` → `COMPLETADO`

---

# TEMPLATE PRP

```markdown
# PRP-XXX: [Título]

> **Estado**: PENDIENTE
> **Fecha**: YYYY-MM-DD
> **Proyecto**: [nombre]

---

## Objetivo

[Qué se construye - estado final deseado en 1-2 oraciones]

## Por Qué

| Problema | Solución |
|----------|----------|
| [Dolor del usuario] | [Cómo lo resuelve esta feature] |

**Valor de negocio**: [Impacto medible - conversiones, tiempo, dinero]

## Qué

### Criterios de Éxito

> Cada criterio debe ser **observable en el browser o en la BD** y estar escrito en el idioma del cliente
> (sirve como checklist de aceptación). Cada uno tiene su fila en la tabla de Validación L3.

- [ ] C1. [Ej: "Un vendedor puede crear un cliente y lo ve en la lista sin recargar"]
- [ ] C2. [Ej: "Un usuario sin rol admin no puede abrir /admin (redirige a /dashboard)"]
- [ ] C3. [Ej: "Al guardar con email inválido aparece el texto 'Email inválido'"]

### Comportamiento Esperado
[Descripción del flujo principal - Happy Path]

---

## Contexto

### Referencias
- `src/features/[existente]/` - Patrón a seguir
- [URL de docs] - API reference

### Arquitectura Propuesta (Feature-First)
```
src/features/[nueva-feature]/
├── components/
├── hooks/
├── services/
├── store/
└── types/
```

### Modelo de Datos (si aplica)
```sql
CREATE TABLE [tabla] (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE [tabla] ENABLE ROW LEVEL SECURITY;
```

---

## Blueprint (Assembly Line)

> IMPORTANTE: Solo definir FASES. Las subtareas se generan al entrar a cada fase
> siguiendo el bucle agéntico (mapear contexto → generar subtareas → ejecutar)

### Fase 1: [Nombre]
**Objetivo**: [Qué se logra al completar esta fase]
**Validación**: [Cómo verificar que está completa]

### Fase 2: [Nombre]
**Objetivo**: [Qué se logra]
**Validación**: [Cómo verificar]

### Fase N: Validación Final
**Objetivo**: Sistema funcionando end-to-end, demostrado con la tabla de Validación de abajo.
**Validación**: los 3 niveles en PASS. Si L3 falla, volver a la fase responsable; máximo 3 intentos por criterio antes de parar y reportar.

---

## Validación (se ejecuta, no se marca)

> Cada nivel se corre en orden. Si uno falla, se arregla antes de pasar al siguiente.
> El PRP pasa a `COMPLETADO` solo cuando L3 está 100% en PASS y el reporte queda enlazado aquí.

### L1 — Código
```bash
npm run typecheck && npm run lint
```

### L2 — Build
```bash
npm run build
```

### L3 — Criterios en browser (skill `playwright-cli`)

| # | Criterio | Pasos (`npx playwright cli ...`) | Esperado | Estado |
|---|----------|----------------------------------|----------|--------|
| C1 | [copiar criterio] | `open /clientes` → `fill eN "Acme"` → `click eM` → `find "Acme"` | 1 match | PENDIENTE |
| C2 | [copiar criterio] | `state-load vendedor.json` → `goto /admin` → `eval "location.pathname"` | `/dashboard` | PENDIENTE |
| C3 | [copiar criterio] | `fill eN "no-es-email" --submit` → `find "Email inválido"` | 1 match | PENDIENTE |

**Reporte**: `.qa-reports/YYYY-MM-DD-[feature]/report.md` (se enlaza al cerrar)

---

## 🧠 Aprendizajes (Self-Annealing / Neural Network)

> Esta sección CRECE con cada error encontrado durante la implementación.
> El conocimiento persiste para futuros PRPs. El mismo error NUNCA ocurre dos veces.

### [YYYY-MM-DD]: [Título del aprendizaje]
- **Error**: [Qué falló]
- **Fix**: [Cómo se arregló]
- **Aplicar en**: [Dónde más aplica este conocimiento]

---

## Gotchas

> Cosas críticas a tener en cuenta ANTES de implementar

- [ ] [Gotcha 1 - ej: "Chart.js requiere dynamic import por SSR"]
- [ ] [Gotcha 2 - ej: "Supabase RLS debe habilitarse en producción"]

## Anti-Patrones

- NO crear nuevos patrones si los existentes funcionan
- NO ignorar errores de TypeScript
- NO hardcodear valores (usar constantes)
- NO omitir validación Zod en inputs de usuario

---

*PRP pendiente aprobación. No se ha modificado código.*
```

---

## 🎯 Stack (Golden Path)

| Capa | Tecnología |
|------|------------|
| Framework | Next.js 16 + React 19 + TypeScript |
| Estilos | Tailwind CSS 3.4 |
| Backend | Supabase (Auth + DB) |
| Validación | Zod |
| Estado | Zustand |
| Testing | Playwright CLI + MCP |
