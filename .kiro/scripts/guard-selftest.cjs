// Self-test for the Kiro guards. Usage: node .kiro/scripts/guard-selftest.cjs
// Feeds sample hook events to guard.cjs and guard-more.cjs and checks the outcome: "allow" (exit 0, no output), "block" (exit 2) or "ask" (exit 0 with a permissionDecision).
// Only builds JSON and runs the guards. It never runs the commands in the samples and touches no file.
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');
const os = require('os');

const REPO = path.resolve(__dirname, '..', '..');
const sh = (command) => ({ tool_name: 'execute_pwsh', cwd: REPO, tool_input: { command } });
const file = (tool_name, p, extra = {}) => ({ tool_name, cwd: REPO, tool_input: { path: p, ...extra } });
const tmp = path.join(os.tmpdir(), 'x');

const cases = [
  // guard.cjs (existing)
  ['guard', 'git', sh('git push origin ui-remodel'), 'block'],
  ['guard', 'git', sh('git add README.md'), 'allow'],
  ['guard', 'git', sh('git add -A'), 'block'],
  // protected
  ['more', 'protected', file('fs_write', 'CLEANUP-AUDIT.md'), 'block'],
  ['more', 'protected', file('str_replace', 'prototype/aitiarch.py'), 'block'],
  ['more', 'protected', file('fs_write', 'spike/notes.md'), 'block'],
  ['more', 'protected', file('fs_write', 'BRIEF.md'), 'block'],
  ['more', 'protected', file('fs_write', 'ui/test/anchoring-holdout/a.zip'), 'block'],
  ['more', 'protected', file('read_file', 'CLEANUP-AUDIT.md'), 'allow'],
  ['more', 'protected', file('fs_write', 'ui/shared/chat.ts'), 'allow'],
  ['more', 'protected', sh('git add "future plan.md"'), 'block'],
  ['more', 'protected', sh('git add NOTES.md'), 'block'],
  ['more', 'protected', sh('git add docs/build-plan.md'), 'block'],
  ['more', 'protected', sh('git add docs/try-it.md ui/shared/chat.ts'), 'allow'],
  ['more', 'protected', sh('git rm --cached BRIEF.md'), 'allow'],
  ['more', 'protected', sh('git rm BRIEF.md'), 'block'],
  ['more', 'protected', sh('git stash -u'), 'block'],
  ['more', 'protected', sh('git stash push -m wip'), 'allow'],
  ['more', 'protected', sh('git restore .'), 'block'],
  ['more', 'protected', sh('git restore --staged .'), 'allow'],
  ['more', 'protected', sh('Remove-Item prototype -Recurse'), 'block'],
  ['more', 'protected', sh('Set-Content -Path CLEANUP-VERIFICATION.md -Value x'), 'block'],
  ['more', 'protected', sh('echo hi > spike\\a.txt'), 'block'],
  ['more', 'protected', sh('Get-Content CLEANUP-AUDIT.md'), 'allow'],
  ['more', 'protected', sh('git status --short'), 'allow'],
  // provider
  ['more', 'provider', sh('claude -p "hi"'), 'ask'],
  ['more', 'provider', sh('codex exec "hi"'), 'ask'],
  ['more', 'provider', sh('kiro-cli chat --no-interactive "hi"'), 'ask'],
  ['more', 'provider', sh('npx claude -p hi'), 'ask'],
  ['more', 'provider', sh('curl https://api.openai.com/v1/responses'), 'ask'],
  ['more', 'provider', sh('claude --version'), 'allow'],
  ['more', 'provider', sh('codex debug prompt-input'), 'allow'],
  ['more', 'provider', sh('node check/invoked.mjs'), 'allow'],
  ['more', 'provider', sh('git commit -m "claude codex notes"'), 'allow'],
  ['more', 'provider', sh('Get-Command claude'), 'allow'],
  // commit (message checks do not need a staged state)
  ['more', 'commit', sh('git commit -m "fix thing\n\nCo-authored-by: Someone <a@b.c>"'), 'block'],
  ['more', 'commit', sh('git commit -m "feat: x (Generated with a tool)"'), 'block'],
  ['more', 'commit', sh('git status'), 'allow'],
  // realconfig
  ['more', 'realconfig', file('read_file', path.join(os.homedir(), '.codex', 'auth.json')), 'block'],
  ['more', 'realconfig', file('read_file', path.join(process.env.APPDATA || 'C:\\Users\\x\\AppData\\Roaming', 'aitiarch', 'pipeline-config.json')), 'block'],
  ['more', 'realconfig', file('read_file', path.join(process.env.APPDATA || 'C:\\Users\\x\\AppData\\Roaming', 'aitiarch', 'projects.json')), 'block'],
  ['more', 'realconfig', file('read_file', path.join(os.homedir(), '.aws', 'credentials')), 'block'],
  ['more', 'realconfig', file('read_file', path.join(tmp, 'pipeline-config.json')), 'allow'],
  ['more', 'realconfig', file('read_file', 'ui/server/pipeline-config-store.ts'), 'allow'],
  ['more', 'realconfig', file('fs_write', path.join(os.homedir(), '.kiro', 'steering', 'x.md')), 'ask'],
  ['more', 'realconfig', file('read_file', path.join(os.homedir(), '.kiro', 'steering', 'x.md')), 'allow'],
  ['more', 'realconfig', sh('Get-Content ~\\.codex\\config.toml'), 'block'],
  ['more', 'realconfig', sh('Set-Content "$env:USERPROFILE\\.kiro\\settings\\mcp.json" x'), 'ask'],
  ['more', 'realconfig', sh('Set-Content pipeline-config.json x'), 'ask'],
  ['more', 'realconfig', sh('Select-String -Path ui\\server\\http.ts -Pattern projects.json'), 'allow'],
  ['more', 'realconfig', sh('node check/invoked.mjs'), 'allow'],
  // the settings file named in a later segment, not the first
  ['more', 'realconfig', sh('echo hi; type projects.json'), 'ask'],
  ['more', 'realconfig', sh('echo hi && node x.js pipeline-config.json'), 'ask'],
  ['more', 'realconfig', sh('echo hi | Set-Content projects.json'), 'ask'],
  // read-only commands on a settings file path
  ['more', 'realconfig', sh('type projects.json'), 'ask'],
  ['more', 'realconfig', sh('cat C:\\x\\pipeline-config.json'), 'ask'],
  ['more', 'realconfig', sh('gc "%APPDATA%\\aitiarch\\projects.json"'), 'ask'],
  ['more', 'realconfig', sh('Select-String -Pattern projects.json -Path ui\\server\\http.ts'), 'allow'],
  ['more', 'realconfig', sh('grep projects.json ui/server/http.ts'), 'allow'],
  ['more', 'realconfig', sh('Get-Content "' + path.join(tmp, 'projects.json') + '"'), 'allow'],
];

let failed = 0;
for (const [which, mode, ev, want] of cases) {
  const script = which === 'guard' ? 'guard.cjs' : 'guard-more.cjs';
  const r = spawnSync(process.execPath, [path.join(__dirname, script), mode], { input: JSON.stringify(ev), encoding: 'utf8', cwd: REPO });
  const asked = r.status === 0 && /"permissionDecision"\s*:\s*"ask"/.test(r.stdout || '');
  const got = r.status === 2 ? 'block' : asked ? 'ask' : r.status === 0 ? 'allow' : 'error(' + r.status + ')';
  const ok = got === want;
  if (!ok) failed++;
  const label = ev.tool_input.command !== undefined ? ev.tool_input.command.split('\n')[0] : ev.tool_name + ' ' + ev.tool_input.path;
  console.log((ok ? 'ok   ' : 'FAIL ') + mode.padEnd(10) + ' want ' + want.padEnd(5) + ' got ' + got.padEnd(5) + ' ' + label.slice(0, 80) + (ok ? '' : '  ' + (r.stderr || '').trim().slice(0, 160)));
}
console.log(failed ? failed + ' of ' + cases.length + ' failed' : 'all ' + cases.length + ' passed');
process.exit(failed ? 1 : 0);
