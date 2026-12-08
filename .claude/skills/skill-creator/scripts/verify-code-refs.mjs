#!/usr/bin/env node
/**
 * verify-code-refs.mjs — Verifica que el codigo de los skills compila.
 *
 * Para cada .claude/skills/<skill>/references/codigo.md:
 *   1. Copia el proyecto (src/, tsconfig, package.json, lockfile) a un directorio temporal.
 *   2. Materializa cada bloque "### N. `path`" (o "Archivo: `path`") + fence en ese directorio.
 *   3. Instala las dependencias del template y las que el SKILL.md declara en lineas `npm install ...`.
 *   4. Corre `tsc --noEmit`. Exit code = el de tsc.
 *
 * Uso:
 *   node .claude/skills/skill-creator/scripts/verify-code-refs.mjs            # todos
 *   node .claude/skills/skill-creator/scripts/verify-code-refs.mjs add-login  # uno o varios
 *   ... --keep                                                               # conserva el temporal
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
const requested = args.filter((a) => !a.startsWith('--'));

const skills = (requested.length ? requested : readdirSync(SKILLS_DIR)).filter((s) =>
  existsSync(join(SKILLS_DIR, s, 'references', 'codigo.md'))
);

if (!skills.length) {
  console.log('No hay skills con references/codigo.md. Nada que verificar.');
  process.exit(0);
}

// 1. Copia temporal del proyecto
const tmp = mkdtempSync(join(tmpdir(), 'builder-os-verify-'));
for (const f of ['tsconfig.json', 'next-env.d.ts', 'package.json', 'package-lock.json']) {
  if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(tmp, f));
}
cpSync(join(ROOT, 'src'), join(tmp, 'src'), { recursive: true });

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
console.log(`\ntsc --noEmit sobre src/ del template + ${total} archivos de ${skills.length} skill(s)\n`);
r = spawnSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], {
  cwd: tmp,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
finish(r.status ?? 1, r.status === 0 ? 'OK: todo el codigo de los skills compila' : 'FALLO: errores de tipos arriba');

function finish(code, msg) {
  console.log(`\n${msg}`);
  if (keep) console.log(`Copia conservada en ${tmp}`);
  else rmSync(tmp, { recursive: true, force: true });
  process.exit(code);
}
