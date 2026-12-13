// Escáner de secretos sin dependencias (seguridad/secretos-incidentes): ficheros versionados + historial de git.
// Uso: node tools/scan-secrets.mjs   (sale con 1 si encuentra algo; muestra fichero:línea con el valor enmascarado)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const RULES = [
  ['JWT / token de HA', /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/],
  ['clave privada', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['token de GitHub', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/],
  ['clave de AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['cabecera Bearer', /Bearer\s+[A-Za-z0-9._~+/-]{30,}/],
  ['asignación de secreto', /\b(?:token|secret|password|passwd|api[_-]?key|access[_-]?token)\b['"]?\s*[:=]\s*['"][A-Za-z0-9._~+/=-]{24,}['"]/i],
];
const mask = (s) => (s.length > 8 ? `${s.slice(0, 4)}…(${s.length} car.)` : '****');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const findings = [];

function scan(where, text) {
  text.split('\n').forEach((line, i) => {
    if (line.length > 5000) return; // ficheros minificados o binarios en texto
    for (const [name, re] of RULES) {
      const m = line.match(re);
      if (m) findings.push(`${where}:${i + 1}  ${name}  ${mask(m[0])}`);
    }
  });
}

const files = git('ls-files').split('\n').filter((f) => f && !/\.(png|jpe?g|gif|ico|woff2?)$/i.test(f) && f !== 'tools/scan-secrets.mjs');
for (const f of files) {
  try {
    scan(f, readFileSync(f, 'utf8'));
  } catch {
    /* borrado en el árbol de trabajo */
  }
}

// Historial: el repositorio es público, un secreto antiguo sigue expuesto.
let history = '';
try {
  history = git('log', '-p', '--all', '--no-color', '--format=commit %h', '--', '.', ':!tools/scan-secrets.mjs');
} catch {
  /* sin historial (clon superficial) */
}
let commit = 'HEAD';
history.split('\n').forEach((line, i) => {
  if (line.startsWith('commit ')) commit = line.slice(7);
  else if (line.startsWith('+') && !line.startsWith('+++')) {
    for (const [name, re] of RULES) {
      const m = line.match(re);
      if (m) findings.push(`historial ${commit} (línea ${i + 1})  ${name}  ${mask(m[0])}`);
    }
  }
});

if (findings.length) {
  console.error(`Posibles secretos (${findings.length}):\n${[...new Set(findings)].join('\n')}`);
  process.exit(1);
}
console.log(`Escaneo de secretos limpio (${files.length} ficheros e historial).`);
