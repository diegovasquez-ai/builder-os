---
name: update-builder
description: "Actualizar Builder OS a la ultima version: trae la carpeta .claude/ (skills, design systems, PRPs, hooks) desde el template. Activar cuando el usuario dice: actualiza el template, hay nueva version, update Builder OS, quiero la ultima version, o cuando se detecta que el template esta desactualizado."
allowed-tools: Read, Bash
---

# Update Builder OS

Actualiza las herramientas de desarrollo (`.claude/`) a la version que vive en el template Builder OS. NO toca tu codigo, tu `CLAUDE.md`, tu `.mcp.json` ni tu memoria.

## Proceso

### Paso 1: Localizar el template

El template se declara en la variable `BUILDER_OS_HOME` del shell del usuario:

```bash
grep -h "BUILDER_OS_HOME=" ~/.bashrc ~/.zshrc 2>/dev/null
```

Formato esperado:
```bash
export BUILDER_OS_HOME="/ruta/a/Builder OS"
```

Si no aparece, pregunta:
> No encontre `BUILDER_OS_HOME`. Indica la ruta de la carpeta donde tienes el template Builder OS.

Verifica que la ruta existe y contiene `.claude/skills/`. Si no, detente e informa.

### Paso 2: Comparar antes de copiar

Muestra al usuario que va a cambiar:

```bash
diff -rq "$BUILDER_OS_HOME/.claude/skills" .claude/skills | grep -v "Only in .claude" || true
diff -rq "$BUILDER_OS_HOME/.claude/design-systems" .claude/design-systems || true
```

Si el proyecto tiene skills propios (carpetas en `.claude/skills/` que no existen en el template), dilo explicitamente: se conservan.

### Paso 3: Actualizar

Copia encima SIN borrar lo que el proyecto agrego, y SIN tocar memoria ni logs:

```bash
tar -C "$BUILDER_OS_HOME" \
  --exclude=.claude/memory --exclude=.claude/logs \
  -cf - .claude | tar -xf -
```

Esto actualiza: `skills/`, `design-systems/`, `PRPs/`, `hooks/`, `settings.json`, `example.mcp.json`.

Si el template elimino o renombro un skill, informa al usuario y pregunta si quiere borrar la version vieja en el proyecto.

### Paso 4: Confirmar

```
Builder OS actualizado.

Actualizado:
- .claude/skills/ (skills del template; los tuyos se conservan)
- .claude/design-systems/
- .claude/PRPs/
- .claude/hooks/ y settings.json

NO modificado:
- CLAUDE.md (tu configuracion de proyecto)
- .claude/memory/ (tu memoria)
- .mcp.json (tus credenciales)
- src/ (tu codigo)
```

Si `CLAUDE.md` del template cambio de forma relevante (nuevos skills en el arbol de decision), sugiere al usuario revisar `$BUILDER_OS_HOME/CLAUDE.md` y ofrece aplicar los cambios a mano.

## Notas

- Nunca uses `rm -rf .claude/` para actualizar: borrarias la memoria del proyecto.
- Si el template es un repo git, puedes hacer `git -C "$BUILDER_OS_HOME" pull` antes del Paso 2 (pregunta primero).
