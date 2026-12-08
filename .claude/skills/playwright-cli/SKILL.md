---
name: playwright-cli
description: "QA automatizado en browser real con Playwright CLI (sesion persistente, snapshots con refs, screenshots a disco). Verifica los criterios de exito de un PRP o reproduce un bug. Activar cuando el usuario dice: testea esto, revisa que funcione, hay un bug, verificalo, checalo en el browser, o al cerrar la Validacion Final de un PRP."
allowed-tools: Read, Write, Bash, Grep, Glob
---

# Skill: QA con Playwright CLI

> Ejecutar QA: $ARGUMENTS

El objetivo de este skill es producir **evidencia**: para cada criterio que se verifica, un comando, un resultado observado y un PASS/FAIL. Sin evidencia no hay "funciona".

---

## El comando

El CLI viene incluido en el paquete `playwright` que ya trae el template (Playwright >= 1.59):

```bash
npx playwright cli <comando>
```

Si el proyecto no tiene `playwright` instalado, usar `npx -y @playwright/cli@latest <comando>`.
Primera vez en la maquina: `npx playwright install chromium`.

**Por que CLI y no el MCP de Playwright**: el CLI guarda snapshots y screenshots a disco y devuelve solo un resumen, asi el contexto no se llena de arboles de accesibilidad. El MCP (`browser_navigate`, `browser_snapshot`) sirve para explorar una pagina desconocida en vivo; para verificar criterios definidos, siempre CLI.

---

## Modelo mental (leer antes de usar)

1. **Sesion persistente.** `open` levanta un browser que queda vivo entre comandos. `goto`, `click`, `fill` actuan sobre esa sesion. Al final, `close`.
2. **Cada comando devuelve un snapshot** con la URL, el titulo, el conteo de errores de consola y un link a un `.yml` en `.playwright-cli/`. No leer ese archivo entero: usar `find` para buscar en el.
3. **Los elementos se referencian por `ref`** (`e3`, `e11`) que aparecen en el snapshot. Tras una navegacion los refs cambian: volver a tomar snapshot antes de interactuar.
4. **Las aserciones se hacen con `find` y `eval`**, no mirando screenshots. El screenshot es evidencia para el humano, no para decidir PASS/FAIL.

```bash
npx playwright cli open http://localhost:3000/login     # abre y navega
npx playwright cli snapshot --filename=.qa-reports/x/01-login.yml
npx playwright cli fill e5 "test@example.com"
npx playwright cli fill e6 "password123" --submit       # --submit presiona Enter
npx playwright cli --raw eval "location.pathname"       # => "/dashboard"
npx playwright cli find "Bienvenido"                    # busca texto en la pagina actual
npx playwright cli console error                        # errores de consola
npx playwright cli screenshot --filename=.qa-reports/x/02-dashboard.png
npx playwright cli close
```

Tambien acepta selectores CSS y locators: `click "getByRole('button', { name: 'Guardar' })"`.

---

## Flujo QA en 5 pasos

### 1. Definir que se verifica

Si viene de un PRP: tomar la tabla **Validacion L3** del PRP tal cual (criterio → comandos → esperado).
Si es un bug o un flujo suelto: escribir 1-5 criterios observables antes de abrir el browser ("al enviar el formulario con email invalido aparece el texto 'Email invalido'").

Crear el directorio de evidencia:

```bash
mkdir -p .qa-reports/$(date +%Y-%m-%d)-<nombre>
```

### 2. Confirmar que la app corre

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000
```

Si no responde, levantarla con `npm run dev` en background y esperar hasta que devuelva 200. Si hace falta un usuario o datos de prueba, crearlos via Supabase MCP (`execute_sql`) antes de empezar.

### 3. Ejecutar criterio por criterio

Por cada criterio: navegar → snapshot → actuar por ref → asertar con `find`/`eval` → screenshot con nombre numerado. Anotar el resultado real al lado del esperado.

Si un paso falla, capturar diagnostico antes de seguir:

```bash
npx playwright cli console error
npx playwright cli requests          # lista numerada de requests
npx playwright cli response-body 7   # cuerpo de la request 7
```

### 4. Cerrar y limpiar

```bash
npx playwright cli close
```

`.playwright-cli/` y `.qa-reports/` estan en `.gitignore`; no se comitean.

### 5. Reportar

Escribir `.qa-reports/<fecha>-<nombre>/report.md`:

```markdown
# QA: <feature o bug>
**Fecha**: YYYY-MM-DD · **Resultado**: PASS | FAIL (n/N criterios)

| # | Criterio | Comando clave | Esperado | Observado | Estado |
|---|----------|---------------|----------|-----------|--------|
| 1 | Login redirige a /dashboard | `eval "location.pathname"` | `/dashboard` | `/dashboard` | PASS |
| 2 | Muestra nombre del usuario | `find "Hola, Diego"` | 1 match | 0 matches | FAIL |

## Evidencia
- `01-login.png`, `02-dashboard.png`
- Errores de consola: 0 (o pegar los relevantes)

## Hallazgos
- [Que fallo, con la request o el error de consola que lo explica]
```

Al usuario se le entrega el resumen: resultado global, criterios que fallaron y por que. Nunca los paths internos ni los YAML.

---

## Patrones utiles

| Necesidad | Comando |
|-----------|---------|
| Reusar login entre corridas | `state-save .qa-reports/auth.json` tras loguear; `state-load .qa-reports/auth.json` despues de `open` |
| Vista movil (PWA, operarios en terreno) | `open --mobile http://localhost:3000` o `open --device="iPhone 15"` |
| Pagina grande, snapshot ruidoso | `snapshot --depth=4` o `find "texto"` en vez de snapshot completo |
| Buscar con regex | `MSYS_NO_PATHCONV=1 npx playwright cli find --regex "/guardar|save/i"` |
| Validar que no hubo errores JS | `console error` debe devolver 0 mensajes (ignorar 404 de favicon si el proyecto no tiene) |
| Esperar carga asincrona | `eval "document.querySelector('[data-loaded]') !== null"` en un loop corto, o reintentar `find` una vez tras 1-2 s |
| Pedir feedback visual al usuario | `show --annotate` abre un dashboard donde marca la pagina y escribe notas |

---

## Gotchas

- **No existen** `npx playwright navigate|click|fill|snapshot`. Esos subcomandos son de `npx playwright cli ...`. Sin el `cli`, Playwright responde con la ayuda del test runner.
- **Git Bash en Windows** convierte argumentos que parecen rutas (`/regex/i`) en `C:/Program Files/Git/...`. Prefijar con `MSYS_NO_PATHCONV=1` cuando el argumento empieza con `/`.
- **URLs con `&`** en PowerShell o cmd se cortan: entrecomillar y en PowerShell usar `--%`.
- **Refs caducan** tras `goto`, `click` que navega o `reload`. Si un `click e5` falla con "ref not found", tomar snapshot de nuevo.
- `screenshot` imprime el codigo Playwright equivalente; es ruido, no error.

---

## Reglas

- SIEMPRE escribir los criterios antes de abrir el browser; el browser no define que es "correcto"
- SIEMPRE asertar con `find`/`eval`; el screenshot es evidencia, no criterio
- NUNCA leer un `.yml` de snapshot completo: `find`, `--depth` o un ref concreto
- SIEMPRE `close` al terminar, incluso si fallo
- SIEMPRE generar `report.md` con la tabla, aunque todo haya pasado
- Un PRP solo pasa a `COMPLETADO` si su tabla L3 esta 100% en PASS y el reporte queda enlazado en el PRP
