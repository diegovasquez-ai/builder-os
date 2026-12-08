#!/usr/bin/env node
/**
 * verify-code-refs.mjs — Verifica que el codigo de los skills compila.
 *
 * Para cada .claude/skills/<skill>/references/codigo.md:
 *   1. Copia el proyecto (src/, public/, tsconfig, package.json, lockfile, configs) a un directorio temporal.
 *   2. Materializa cada bloque "### N. `path`" (o "Archivo: `path`") + fence en ese directorio.
 *      Si el codigo.md dice `> Depende de: a, b`, materializa tambien a y b.
 *   3. Instala las dependencias del template y las que el SKILL.md declara en lineas `npm install ...`.
 *   4. Corre `tsc --noEmit`, `eslint src` y `next build` (con env de Supabase ficticio).
 *
 * Uso:
 *   node .claude/skills/skill-creator/scripts/verify-code-refs.mjs            # todos
 *   node .claude/skills/skill-creator/scripts/verify-code-refs.mjs add-crud   # uno o varios (+ sus dependencias)
 *   ... --keep                                                               # conserva el temporal
 *   ... --no-build                                                           # solo tsc + eslint (mas rapido)
 */
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const SKILLS_DIR = join(ROOT, '.claude', 'skills');
const TYPES_FOR = { 'web-push': '@types/web-push' };

const args = process.argv.slice(2);
const keep = args.includes('--keep');
const noBuild = args.includes('--no-build');
const requested = args.filter((a) => !a.startsWith('--'));

const hasRef = (s) => existsSync(join(SKILLS_DIR, s, 'references', 'codigo.md'));

// Un codigo.md puede declarar `> Depende de: add-login, add-roles`: esos skills se
// materializan tambien (su codigo importa el de ellos). Orden: dependencias primero.
const skills = [];
function addSkill(s) {
  if (skills.includes(s) || !hasRef(s)) return;
  const ref = readFileSync(join(SKILLS_DIR, s, 'references', 'codigo.md'), 'utf8');
  const deps = ref.match(/^> Depende de: (.+)$/m);
  if (deps) for (const d of deps[1].split(/[,\s]+/).filter(Boolean)) addSkill(d);
  skills.push(s);
}
for (const s of requested.length ? requested : readdirSync(SKILLS_DIR)) addSkill(s);

if (!skills.length) {
  console.log('No hay skills con references/codigo.md. Nada que verificar.');
  process.exit(0);
}

// 1. Copia temporal del proyecto (lo que tsc, eslint y next build necesitan)
const tmp = mkdtempSync(join(tmpdir(), 'builder-os-verify-'));
for (const f of [
  'tsconfig.json',
  'next-env.d.ts',
  'package.json',
  'package-lock.json',
  'next.config.ts',
  'eslint.config.mjs',
  'tailwind.config.ts',
  'postcss.config.js',
  'components.json',
]) {
  if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(tmp, f));
}
cpSync(join(ROOT, 'src'), join(tmp, 'src'), { recursive: true });
if (existsSync(join(ROOT, 'public'))) cpSync(join(ROOT, 'public'), join(tmp, 'public'), { recursive: true });

// 2. Materializar
const extraDeps = new Set();
let total = 0;

for (const skill of skills) {
  const dir = join(SKILLS_DIR, skill);
  // Normalizar CRLF: los regex de abajo asumen \n
  const ref = readFileSync(join(dir, 'references', 'codigo.md'), 'utf8').replace(/\r\n/g, '\n');
  const skillMd = readFileSync(join(dir, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');

  for (const m of skillMd.matchAll(/npm install ([^\n`]+)/g)) {
    for (const pkg of m[1].trim().split(/\s+/)) {
      if (!pkg || pkg.startsWith('-')) continue;
      extraDeps.add(pkg);
      const base = pkg.replace(/@[\d^~][^@]*$/, '');
      if (TYPES_FOR[base]) extraDeps.add(TYPES_FOR[base]);
    }
  }

  let n = 0;
  for (const sec of ref.split(/^(?=### \d+\. )/m)) {
    const head = sec.match(/^### \d+\. (.*)/);
    if (!head) continue;
    const pathMatch = head[1].match(/`([^`]+)`/) ?? sec.match(/^Archivo: `([^`]+)`/m);
    const fence = sec.match(/^```[a-z]*\n([\s\S]*?)^```/m);
    if (!pathMatch || !fence) continue;

    const path = pathMatch[1].replace(/<timestamp>|\$\(date[^)]*\)/g, '20000101000000');
    if (!path.includes('/') && !path.includes('.')) continue; // titulo sin ruta (ej. "Migracion `profiles`")

    const target = join(tmp, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, fence[1]);
    n++;
  }
  console.log(`${skill}: ${n} archivos materializados`);
  if (n === 0) {
    finish(1, `FALLO: ${skill}/references/codigo.md no produjo archivos. Revisa el formato "### N. \`ruta\`" + fence.`);
  }
  total += n;
}

// Si un paquete aparece con y sin version (ej. @polar-sh/sdk@0.49 y @polar-sh/sdk), gana el fijado
for (const pkg of [...extraDeps]) {
  const base = pkg.replace(/@[\d^~][^@]*$/, '');
  if (base !== pkg && extraDeps.has(base)) extraDeps.delete(base);
}

// 3. Instalar
const npm = (...a) =>
  spawnSync('npm', ['--silent', '--no-audit', '--no-fund', ...a], {
    cwd: tmp,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

console.log(`\nInstalando dependencias del template en ${tmp} ...`);
let r = npm(existsSync(join(tmp, 'package-lock.json')) ? 'ci' : 'install');
if (r.status !== 0) finish(r.status ?? 1, 'npm install del template fallo');

if (extraDeps.size) {
  const list = [...extraDeps];
  console.log(`Instalando dependencias de los skills: ${list.join(' ')}`);
  r = npm('install', '--no-save', ...list);
  if (r.status !== 0) finish(r.status ?? 1, 'npm install de dependencias de skills fallo');
}

// 4. tsc
const npx = (args, env = {}) =>
  spawnSync('npx', args, {
    cwd: tmp,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...env },
  });

console.log(`\ntsc --noEmit sobre src/ del template + ${total} archivos de ${skills.length} skill(s)\n`);
r = npx(['tsc', '--noEmit', '-p', 'tsconfig.json']);
if (r.status !== 0) finish(r.status ?? 1, 'FALLO: errores de tipos arriba');

// 5. eslint (reglas de React/hooks que tsc no ve: componentes creados en render, deps de hooks, entidades)
console.log('\neslint src/\n');
r = npx(['eslint', 'src']);
if (r.status !== 0) finish(r.status ?? 1, 'FALLO: errores de lint arriba');

// 6. next build (prerender: useSearchParams sin Suspense, props de paginas, imports server/client,
//    SDKs CommonJS). Toda `process.env.X` que use el codigo recibe un valor ficticio: un modulo que
//    valida secretos al cargarse (no dentro del handler) rompe el build, y eso es un bug del skill.
if (!noBuild) {
  const env = {
    NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
  };
  for (const name of envVarsIn(join(tmp, 'src'))) env[name] ??= 'verify';
  for (const name of Object.keys(env)) if (process.env[name]) delete env[name];
  console.log(`\nnext build (env ficticio: ${Object.keys(env).join(', ')})\n`);
  r = npx(['next', 'build'], env);
  if (r.status !== 0) finish(r.status ?? 1, 'FALLO: next build arriba');
}

function envVarsIn(dir) {
  const names = new Set();
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx|js|mjs)$/.test(e.name)) {
        for (const m of readFileSync(p, 'utf8').matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)) names.add(m[1]);
      }
    }
  };
  walk(dir);
  return names;
}

finish(0, `OK: todo el codigo de los skills compila, pasa lint${noBuild ? '' : ' y buildea'}`);

function finish(code, msg) {
  console.log(`\n${msg}`);
  if (keep) console.log(`Copia conservada en ${tmp}`);
  else rmSync(tmp, { recursive: true, force: true });
  process.exit(code);
}
