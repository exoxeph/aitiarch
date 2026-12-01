// Self-test for the Kiro guards. Usage: node .kiro/scripts/guard-selftest.cjs
// Feeds sample hook events to guard.cjs and guard-more.cjs and checks the outcome: "allow" (exit 0, no output), "block" (exit 2) Kiro hooks have no "ask", so no case may emit one (see the last checks).
// Only builds JSON and runs the guards. It never runs the commands in the samples. Its one side effect is two small message files in a scratch folder under the temp folder, removed at the end.
'use strict';
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const os = require('os');

const REPO = path.resolve(__dirname, '..', '..');
const sh = (command) => ({ tool_name: 'execute_pwsh', cwd: REPO, tool_input: { command } });
const file = (tool_name, p, extra = {}) => ({ tool_name, cwd: REPO, tool_input: { path: p, ...extra } });
const tmp = path.join(os.tmpdir(), 'x');
const msgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-selftest-'));
const badMsg = path.join(msgDir, 'bad.txt'), goodMsg = path.join(msgDir, 'good.txt');
fs.writeFileSync(badMsg, 'fix thing\n\nCo-authored-by: Someone <a@b.c>\n');
fs.writeFileSync(goodMsg, 'fix thing\n');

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
  ['more', 'provider', sh('claude -p "hi"'), 'block'],
  ['more', 'provider', sh('codex exec "hi"'), 'block'],
  ['more', 'provider', sh('kiro-cli chat --no-interactive "hi"'), 'block'],
  ['more', 'provider', sh('npx claude -p hi'), 'block'],
  ['more', 'provider', sh('curl https://api.openai.com/v1/responses'), 'block'],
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
  ['more', 'realconfig', file('fs_write', path.join(os.homedir(), '.kiro', 'steering', 'x.md')), 'block'],
  ['more', 'realconfig', file('read_file', path.join(os.homedir(), '.kiro', 'steering', 'x.md')), 'allow'],
  ['more', 'realconfig', sh('Get-Content ~\\.codex\\config.toml'), 'block'],
  ['more', 'realconfig', sh('Set-Content "$env:USERPROFILE\\.kiro\\settings\\mcp.json" x'), 'block'],
  ['more', 'realconfig', sh('Set-Content pipeline-config.json x'), 'block'],
  ['more', 'realconfig', sh('Select-String -Path ui\\server\\http.ts -Pattern projects.json'), 'allow'],
  ['more', 'realconfig', sh('node check/invoked.mjs'), 'allow'],
  // the settings file named in a later segment, not the first
  ['more', 'realconfig', sh('echo hi; type projects.json'), 'block'],
  ['more', 'realconfig', sh('echo hi && node x.js pipeline-config.json'), 'block'],
  ['more', 'realconfig', sh('echo hi | Set-Content projects.json'), 'block'],
  // read-only commands on a settings file path
  ['more', 'realconfig', sh('type projects.json'), 'block'],
  ['more', 'realconfig', sh('cat C:\\x\\pipeline-config.json'), 'block'],
  ['more', 'realconfig', sh('gc "%APPDATA%\\aitiarch\\projects.json"'), 'block'],
  ['more', 'realconfig', sh('Select-String -Pattern projects.json -Path ui\\server\\http.ts'), 'allow'],
  ['more', 'realconfig', sh('grep projects.json ui/server/http.ts'), 'allow'],
  ['more', 'realconfig', sh('Get-Content "' + path.join(tmp, 'projects.json') + '"'), 'allow'],
  // commit message forms: the trailer check sees -m x, -mx, -am x, -amx, --message x, --message=x, --trailer, and message files in every form
  ['more', 'commit', sh('git commit -m"fix x\n\nCo-authored-by: A <a@b.c>"'), 'block'],
  ['more', 'commit', sh('git commit -am"fix x (Generated with a tool)"'), 'block'],
  ['more', 'commit', sh('git commit --message="fix x\n\nCo-authored-by: A <a@b.c>"'), 'block'],
  ['more', 'commit', sh('git commit --message "feat x (Generated by a tool)"'), 'block'],
  ['more', 'commit', sh('git commit -m fix --trailer "Co-authored-by: A <a@b.c>"'), 'block'],
  ['more', 'commit', sh('git commit --file="' + badMsg + '"'), 'block'],
  ['more', 'commit', sh('git commit --file "' + badMsg + '"'), 'block'],
  ['more', 'commit', sh('git commit -F"' + badMsg + '"'), 'block'],
  ['more', 'commit', sh('git commit -F "' + badMsg + '"'), 'block'],
  ['more', 'commit', sh('git commit -aF "' + badMsg + '"'), 'block'],
  // protected files named on the commit line
  ['more', 'commit', sh('git commit BRIEF.md -m "fix x"'), 'block'],
  ['more', 'commit', sh('git commit -m "fix x" -- CLEANUP-AUDIT.md'), 'block'],
  // clean commits are not blocked (message file clean; plain -m on the working branch)
  ['more', 'commit', sh('git commit --file="' + goodMsg + '"'), 'allow'],
  ['more', 'commit', sh('git commit -m "Fix self-test count in Kiro README"'), 'allow'],
  // copy and download over a protected file; reading one as a copy source is fine
  ['more', 'protected', sh('Copy-Item notes.txt CLEANUP-AUDIT.md'), 'block'],
  ['more', 'protected', sh('Copy-Item -Path a.txt -Destination BRIEF.md'), 'block'],
  ['more', 'protected', sh('cp a.txt prototype/a.txt'), 'block'],
  ['more', 'protected', sh('copy a.txt spike\\a.txt'), 'block'],
  ['more', 'protected', sh('xcopy src spike /E'), 'block'],
  ['more', 'protected', sh('robocopy src prototype /E'), 'block'],
  ['more', 'protected', sh('mv a.txt BRIEF.md'), 'block'],
  ['more', 'protected', sh('Move-Item a.txt CLEANUP-AUDIT.md'), 'block'],
  ['more', 'protected', sh('ren BRIEF.md other.md'), 'block'],
  ['more', 'protected', sh('Invoke-WebRequest https://example.com -OutFile CLEANUP-X.md'), 'block'],
  ['more', 'protected', sh('curl -o BRIEF.md https://example.com'), 'block'],
  ['more', 'protected', sh('curl -oBRIEF.md https://example.com'), 'block'],
  ['more', 'protected', sh('curl --output=BRIEF.md https://example.com'), 'block'],
  ['more', 'protected', sh('wget -O spike/a.txt https://example.com'), 'block'],
  ['more', 'protected', sh('Copy-Item CLEANUP-AUDIT.md "' + path.join(tmp, 'a.md') + '"'), 'allow'],
  ['more', 'protected', sh('cp ui/shared/chat.ts "' + path.join(tmp, 'chat.ts') + '"'), 'allow'],
  ['more', 'protected', sh('curl -o "' + path.join(tmp, 'a.json') + '" https://example.com/a.json'), 'allow'],
  // home-folder shorthands are expanded before the credential and ~/.codex checks
  ['more', 'realconfig', sh('cat ~/.aws/credentials'), 'block'],
  ['more', 'realconfig', sh('Get-Content $env:USERPROFILE/.aws/credentials'), 'block'],
  ['more', 'realconfig', sh('type %USERPROFILE%\\.codex\\auth.json'), 'block'],
  ['more', 'realconfig', sh('Get-Content $HOME/.codex/config.toml'), 'block'],
  ['more', 'realconfig', sh('cat ~/.codex/auth.json'), 'block'],
  ['more', 'realconfig', file('read_file', '~/.codex/auth.json'), 'block'],
  ['more', 'realconfig', file('read_file', '$env:USERPROFILE\\.aws\\credentials'), 'block'],
  // obfuscated or nested commands block (protected hook runs on every shell command)
  ['more', 'protected', sh('echo $(Get-Date)'), 'block'],
  ['more', 'protected', sh('echo `whoami`'), 'block'],
  ['more', 'protected', sh('iex "Get-Date"'), 'block'],
  ['more', 'protected', sh('Invoke-Expression $x'), 'block'],
  ['more', 'protected', sh('Start-Process notepad'), 'block'],
  ['more', 'protected', sh('powershell -EncodedCommand AAAA'), 'block'],
  ['more', 'protected', sh('pwsh -enc AAAA'), 'block'],
  ['more', 'protected', sh('Get-Content -Encoding utf8 README.md'), 'allow'],
  ['more', 'protected', sh('npm test'), 'allow'],
  ['more', 'provider', sh('codex --version'), 'allow'],
  ['more', 'provider', sh('codex --help'), 'allow'],
  ['more', 'provider', sh('claude --help'), 'allow'],
  ['more', 'commit', sh('git commit -m "fix: plain message"'), 'allow'],
];

let failed = 0;
for (const [which, mode, ev, want] of cases) {
  const script = which === 'guard' ? 'guard.cjs' : 'guard-more.cjs';
  const r = spawnSync(process.execPath, [path.join(__dirname, script), mode], { input: JSON.stringify(ev), encoding: 'utf8', cwd: REPO });
  const asked = /permissionDecision/.test(r.stdout || '');
  const got = asked ? 'ask' : r.status === 2 ? 'block' : r.status === 0 ? 'allow' : 'error(' + r.status + ')';
  const ok = got === want;
  if (!ok) failed++;
  const label = ev.tool_input.command !== undefined ? ev.tool_input.command.split('\n')[0] : ev.tool_name + ' ' + ev.tool_input.path;
  console.log((ok ? 'ok   ' : 'FAIL ') + mode.padEnd(10) + ' want ' + want.padEnd(5) + ' got ' + got.padEnd(5) + ' ' + label.slice(0, 80) + (ok ? '' : '  ' + (r.stderr || '').trim().slice(0, 160)));
}
// No code path may emit an "ask": every case above must be allow or block, and no guard source may mention permissionDecision.
const scriptsDir = __dirname;
const guardSources = [path.join(scriptsDir, 'guard.cjs'), path.join(scriptsDir, 'guard-more.cjs')]
  .concat(fs.readdirSync(path.join(scriptsDir, 'lib')).filter((n) => n.endsWith('.cjs')).map((n) => path.join(scriptsDir, 'lib', n)));
const askSources = guardSources.filter((p) => /permissionDecision|['"]ask['"]/.test(fs.readFileSync(p, 'utf8')));
const noAskOk = askSources.length === 0 && !cases.some((c) => c[3] === 'ask');
if (!noAskOk) failed++;
console.log((noAskOk ? 'ok   ' : 'FAIL ') + 'no-ask     no guard source or expectation emits "ask"' + (askSources.length ? ' in ' + askSources.map((p) => path.basename(p)).join(', ') : ''));
console.log(failed ? failed + ' failed' : 'all ' + cases.length + ' cases and the no-ask check passed');
fs.rmSync(msgDir, { recursive: true, force: true }); // the scratch folder made above, nothing else
process.exit(failed ? 1 : 0);
