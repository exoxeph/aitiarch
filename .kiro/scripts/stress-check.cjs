// Run one browser check several times in a row and count passes. This is how the flaky checks were measured (8 runs each).
// Usage: node .kiro/scripts/stress-check.cjs <check-name> [--runs 8] [--build] [--timeout 240] [--arg <extra arg for the check>]
//   <check-name>  file name under ui/check without .mjs, for example: invoked, typing-help
//   --build       run `vite build` once first (the checks serve ui/dist)
// Runs one after the other, never in parallel (parallel runs create their own flakes). Logs go to a folder in the OS temp folder, not the repo:
// the folder is printed at the end. Only the last 15 lines of a failed run are printed. No provider is called: the checks use fake providers.
// Exit code 0 when every run passed, 1 otherwise.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
const UI = path.join(REPO, 'ui');
const argv = process.argv.slice(2);
const name = argv.find((a) => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--runs' && argv[argv.indexOf(a) - 1] !== '--timeout' && argv[argv.indexOf(a) - 1] !== '--arg');
const opt = (flag, dflt) => { const i = argv.indexOf(flag); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const runs = Math.min(30, Math.max(1, parseInt(opt('--runs', '8'), 10) || 8));
const timeoutS = Math.max(30, parseInt(opt('--timeout', '240'), 10) || 240);
const extra = argv.includes('--arg') ? [opt('--arg', '')] : [];

if (!name || !/^[\w.-]+$/.test(name)) { console.error('Usage: node .kiro/scripts/stress-check.cjs <check-name> [--runs 8] [--build] [--timeout 240] [--arg X]'); process.exit(2); }
const script = path.join(UI, 'check', name + '.mjs');
if (!fs.existsSync(script)) { console.error('No such check: ' + script); process.exit(2); }

const src = fs.readFileSync(script, 'utf8');
if (/createApp|createHost/.test(src) && !/config-isolation/.test(src)) {
  console.error('WARNING: ' + name + ' starts the app but does not import config-isolation.mjs. It could touch the real config folder. Not running.');
  process.exit(2);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const logDir = path.join(os.tmpdir(), 'aitiarch-stress-' + name + '-' + stamp);
const outDir = path.join(logDir, 'screens');
fs.mkdirSync(outDir, { recursive: true });

const env = { ...process.env, BATCH2A_OUTPUT: outDir, GROVE_OUTPUT: outDir };
delete env.AITIARCH_CONFIG_DIR; // the check sets its own empty temp folder

if (argv.includes('--build')) {
  const vite = path.join(UI, 'node_modules', 'vite', 'bin', 'vite.js');
  console.log('building ui (vite build)...');
  const b = spawnSync(process.execPath, [vite, 'build'], { cwd: UI, env, encoding: 'utf8', timeout: 300000 });
  fs.writeFileSync(path.join(logDir, 'build.log'), (b.stdout || '') + (b.stderr || ''));
  if (b.status !== 0) { console.error('build failed, see ' + path.join(logDir, 'build.log')); process.exit(1); }
}

let passed = 0;
const times = [];
for (let i = 1; i <= runs; i++) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [script, ...extra], { cwd: UI, env, encoding: 'utf8', timeout: timeoutS * 1000, maxBuffer: 64 * 1024 * 1024 });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const text = (r.stdout || '') + (r.stderr || '');
  fs.writeFileSync(path.join(logDir, 'run-' + String(i).padStart(2, '0') + '.log'), text);
  const ok = r.status === 0 && !r.error;
  if (ok) passed++;
  times.push(Number(secs));
  console.log('run ' + String(i).padStart(2) + '/' + runs + '  ' + (ok ? 'pass' : 'FAIL') + '  ' + secs + 's' + (r.error ? '  (' + r.error.code + ')' : ''));
  if (!ok) console.log(text.trim().split(/\r?\n/).slice(-15).map((l) => '    ' + l.slice(0, 200)).join('\n'));
}
console.log('\n' + name + ': ' + passed + '/' + runs + ' passed; ' + (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1) + 's average');
console.log('logs: ' + logDir);
process.exit(passed === runs ? 0 : 1);
