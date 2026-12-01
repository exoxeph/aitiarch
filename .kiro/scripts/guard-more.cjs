// PreToolUse guards added on top of guard.cjs, from the rules the owner set during the Kiro session.
// Usage: node .kiro/scripts/guard-more.cjs <protected|provider|commit|realconfig>
//   protected   no edits (incl. copy/download over them) to the protected untracked files; no staging of anything that must stay unpublished; no `git stash -u`; no bulk restore; blocks obfuscated or nested commands
//   provider    blocks any real model-provider call (claude, codex, kiro-cli, gemini, or curl to a provider API)
//   commit      blocks an attribution trailer, staged protected files, and a commit off ui-remodel
//   realconfig  blocks the real pipeline-config.json / projects.json, ~/.codex and credential files; blocks writes under ~/.kiro
// Reads the hook event JSON on stdin. Exit 2 blocks (reason on stderr). Kiro hooks cannot ask, so every refusal is a block.
// Any internal error exits 1 (non-blocking), so a bug here never wedges the session.
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const sh = require('./lib/shell.cjs');
const P = require('./lib/policy.cjs');

const mode = process.argv[2];

function block(reason) {
  process.stderr.write('BLOCKED by .kiro guard (' + mode + '): ' + reason + '\n');
  process.exit(2);
}
// Kiro hooks have no ask, so anything that would need the owner's go-ahead is blocked instead.
// The owner can run the command in a terminal if it is intended.
const RUN_SELF = ' If intended, run it yourself in a terminal.';
function needsOwner(reason) {
  block(reason.replace(/[\s.?!]+$/, '') + '.' + RUN_SELF);
}

// Debug switch: with AITIARCH_GUARD_LOG set, append the event's shape (keys and values, strings cut to 80 chars)
// to %TEMP%\guard-events.log. Never affects a decision; any logging error is ignored.
function logShape(v, depth) {
  if (typeof v === 'string') return v.length > 80 ? v.slice(0, 80) + '...(' + v.length + ')' : v;
  if (v === null || typeof v !== 'object') return v;
  if (depth > 6) return '[deep]';
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => logShape(x, depth + 1));
  const out = {};
  for (const k of Object.keys(v).slice(0, 40)) out[k] = logShape(v[k], depth + 1);
  return out;
}
function debugLog(ev) {
  if (!process.env.AITIARCH_GUARD_LOG) return;
  try {
    fs.appendFileSync(path.join(os.tmpdir(), 'guard-events.log'), JSON.stringify({ mode, ev: logShape(ev, 0) }) + '\n');
  } catch { /* logging must never change a decision */ }
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  try {
    const ev = JSON.parse(raw.replace(/^\uFEFF/, ''));
    debugLog(ev);
    const cwd = ev.cwd || P.REPO;
    const input = ev.tool_input || {};
    const cmd = typeof input.command === 'string' ? input.command : null;
    const tool = ev.tool_name || '';
    if (mode === 'protected') return checkProtected(tool, input, cmd, cwd);
    if (mode === 'provider') return cmd === null ? undefined : checkProvider(cmd, cwd);
    if (mode === 'commit') return cmd === null ? undefined : checkCommit(cmd, cwd);
    if (mode === 'realconfig') return checkRealConfig(tool, input, cmd, cwd);
    throw new Error('unknown mode ' + mode);
  } catch (e) {
    process.stderr.write('guard-more error (not blocking): ' + e.message + '\n');
    process.exit(1);
  }
});

const nonFlags = (args) => args.filter((a) => !a.startsWith('-'));

// ---- protected files ---------------------------------------------------------
function checkProtected(tool, input, cmd, cwd) {
  if (cmd === null) {
    if (!P.WRITE_TOOLS.test(tool)) return;
    for (const p of P.collectPaths(input, '', [])) {
      if (P.isEditProtected(P.relInRepo(p, cwd))) block('protected file, do not edit, move or delete it (AGENTS.md rule 6): ' + p);
    }
    return;
  }
  for (const seg of sh.allSegments(cmd)) {
    const g = sh.gitOf(seg, cwd);
    if (g) {
      const { sub, args, dir } = g;
      if (sub === 'stash' && args.some((a) => /^(--include-untracked|--all)$/.test(a) || /^-[a-zA-Z]*[uaUA][a-zA-Z]*$/.test(a))) {
        block('git stash with -u/-a/--all sweeps up protected untracked files. Stash nothing, or name explicit tracked paths.');
      }
      if (sub === 'add') {
        for (const a of nonFlags(args)) {
          if (P.isNeverStage(P.relInRepo(a, dir))) block('this file must stay unstaged and unpublished (AGENTS.md rules 6 and 7): ' + a);
        }
      }
      if (sub === 'rm' || sub === 'mv') {
        const cachedOnly = sub === 'rm' && args.includes('--cached');
        if (!cachedOnly) for (const a of nonFlags(args)) {
          if (P.isEditProtected(P.relInRepo(a, dir))) block('protected file, do not remove or move it: ' + a);
        }
      }
      if ((sub === 'restore' || sub === 'checkout') && args.some((a) => a === '.' || a === ':/' || a === '*')) {
        const stagedOnly = args.includes('--staged') && !args.includes('--worktree') && !args.includes('-W');
        if (!stagedOnly) block('git ' + sub + ' of "." discards changes you did not make. Name explicit files.');
      }
      continue;
    }
    const { exe, args } = sh.exeOf(seg);
    if (P.COPY_EXES.has(exe)) {
      const dest = copyDest(exe, args);
      if (dest && P.isEditProtected(P.relInRepo(dest, cwd))) block('copy over a protected file: ' + dest);
    } else if (P.WRITE_EXES.has(exe)) {
      for (const a of nonFlags(args)) {
        for (const one of a.split(',')) {
          if (P.isEditProtected(P.relInRepo(one.trim(), cwd))) block('protected file, do not edit, move or delete it (AGENTS.md rule 6): ' + one);
        }
      }
    }
    if (P.DOWNLOAD_EXES.has(exe)) {
      for (const t of outputTargets(exe, args)) {
        if (P.isEditProtected(P.relInRepo(t, cwd))) block('download over a protected file: ' + t);
      }
    }
    for (const t of sh.redirectTargets(seg)) {
      if (P.isEditProtected(P.relInRepo(t, cwd))) block('redirect into a protected file: ' + t);
    }
  }
  // After the blocking checks, so a block wins. Text matching cannot see inside these.
  if (P.OBFUSCATED.test(cmd)) needsOwner('Obfuscated or nested command (dollar-paren, backtick, iex, Invoke-Expression, Start-Process, -EncodedCommand), which the guards cannot inspect');
}

// Destination of a copy command: -Destination / -t value, else robocopy / xcopy's second path, else the last path.
function copyDest(exe, args) {
  const slashFlags = exe === 'xcopy' || exe === 'robocopy' || exe === 'copy';
  const lower = args.map((a) => a.toLowerCase());
  for (let i = 0; i < args.length; i++) {
    const m = /^-(destination|dest|t|target-directory)(?::|=)?(.*)$/i.exec(args[i]);
    if (!m) continue;
    if (m[2]) return m[2];
    if (args[i + 1]) return args[i + 1];
  }
  const pos = args.filter((a, i) => !a.startsWith('-') && !(slashFlags && /^\/[A-Za-z?]+([:\w]*)$/.test(a)) && !/^-(path|literalpath)$/.test(lower[i - 1] || ''));
  if (exe === 'xcopy' || exe === 'robocopy') return pos[1] || null;
  return pos.length >= 2 ? pos[pos.length - 1] : null;
}

// Output file named by a downloader: -OutFile x, -OutFile:x, -o x, -ox, --output x, --output=x, wget -O x.
function outputTargets(exe, args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    let m;
    if ((m = /^-outfile(?::|=)?(.*)$/i.exec(a))) out.push(m[1] || args[i + 1] || '');
    else if ((m = /^--output(?:=(.*))?$/.exec(a))) out.push(m[1] || args[i + 1] || '');
    else if (exe === 'wget' && (m = /^-O(.*)$/.exec(a))) out.push(m[1] || args[i + 1] || '');
    else if ((exe === 'curl' || exe === 'wget') && (m = /^-o(.*)$/.exec(a))) out.push(m[1] || args[i + 1] || '');
  }
  return out.filter(Boolean);
}

// ---- live provider calls -----------------------------------------------------
const WRAPPERS = new Set(['npx', 'pnpx', 'bunx', 'pnpm', 'npm', 'yarn']);
const WEB_EXES = new Set(['curl', 'wget', 'invoke-webrequest', 'iwr', 'irm', 'invoke-restmethod']);
const baseName = (s) => s.replace(/^.*[\\/]/, '').toLowerCase().replace(/\.(exe|cmd|ps1)$/, '');
function checkProvider(cmd, cwd) {
  for (const seg of sh.allSegments(cmd)) {
    let { exe, args } = sh.exeOf(seg);
    if (WEB_EXES.has(exe) && P.PROVIDER_HOSTS.test(seg)) {
      needsOwner('This calls a model provider API directly. A real provider call needs the owner\'s approval for that call (AGENTS.md rule 1).');
    }
    if (WRAPPERS.has(exe)) {
      const hit = nonFlags(args).slice(0, 2).find((x) => P.PROVIDER_EXES.has(baseName(x)));
      if (!hit) continue;
      const i = args.indexOf(hit);
      exe = baseName(hit);
      args = args.slice(i + 1);
    }
    if (!P.PROVIDER_EXES.has(exe)) continue;
    const safe = args.length > 0 && args.every((a) => P.PROVIDER_SAFE_FLAG.test(a));
    const free = exe === 'codex' && args[0] === 'debug' && args[1] === 'prompt-input'; // lists the tools the model would see; no model call
    if (!safe && !free) {
      needsOwner('"' + exe + '" may make a live provider call. Tests and checks must use the fake providers; a real call needs the owner\'s approval for that call (AGENTS.md rule 1).');
    }
  }
}

// ---- commits -----------------------------------------------------------------
// Message and message-file forms: -m x, -mx, -am x, -amx, --message x, --message=x, -F f, -Ff, -aF f, --file f, --file=f,
// --trailer x. Also the pathspecs of `git commit <paths>`.
const LONG_VALUE = new Set(['--author', '--date', '--reuse-message', '--reedit-message', '--fixup', '--squash', '--template', '--cleanup']);
function parseCommitArgs(args) {
  const messages = [], files = [], paths = [];
  let rest = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (rest || !a.startsWith('-')) { paths.push(a); continue; }
    if (a === '--') { rest = true; continue; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const name = eq < 0 ? a : a.slice(0, eq);
      const val = eq < 0 ? null : a.slice(eq + 1);
      if (name === '--message' || name === '--trailer') messages.push(val !== null ? val : args[++i] || '');
      else if (name === '--file') files.push(val !== null ? val : args[++i] || '');
      else if (val === null && LONG_VALUE.has(name)) i++;
      continue;
    }
    for (let j = 1; j < a.length; j++) {
      const c = a[j];
      if (!'mFCct'.includes(c)) continue;
      const val = a.slice(j + 1) || args[++i] || '';
      if (c === 'm') messages.push(val);
      else if (c === 'F') files.push(val);
      break;
    }
  }
  const unq = (v) => v.replace(/^["']|["']$/g, '');
  return { messages: messages.map(unq), files: files.map(unq), paths: paths.filter((p) => p !== '-') };
}
function checkCommit(cmd, cwd) {
  let found = null;
  for (const seg of sh.allSegments(cmd)) {
    const g = sh.gitOf(seg, cwd);
    if (g && g.sub === 'commit') { found = g; break; }
  }
  if (!found) return;
  const parsed = parseCommitArgs(found.args);
  let text = cmd + '\n' + parsed.messages.join('\n');
  for (const f of parsed.files) {
    if (f === '-') continue;
    try { text += '\n' + fs.readFileSync(path.resolve(found.dir, f), 'utf8'); } catch { /* unreadable message file: nothing to scan */ }
  }
  if (P.ATTRIBUTION.test(text)) block('no attribution trailer or "generated with" line in commit messages (owner rule).');
  for (const a of parsed.paths) {
    if (P.isNeverStage(P.relInRepo(a, found.dir))) block('this file must never be committed (AGENTS.md rules 6 and 7): ' + a);
  }
  if (!P.insideRepo(found.dir)) return;
  const git = (...a) => execFileSync('git', ['-C', found.dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const staged = git('diff', '--cached', '--name-only', '-z').split('\0').filter(Boolean);
  const bad = staged.filter((n) => P.isNeverStage(P.relInRepo(n)));
  if (bad.length) block('staged files that must never be committed: ' + bad.slice(0, 5).join(', ') + (bad.length > 5 ? ' ...' : '') + '. Unstage them with git restore --staged <path>.');
  const branch = git('branch', '--show-current').trim();
  if (branch && branch !== P.BRANCH) needsOwner('You are on "' + branch + '", not "' + P.BRANCH + '", so this commit is blocked');
}

// ---- real settings, other tools' folders, credentials ------------------------
// A read-only command (type, cat, Get-Content ...) is blocked when an argument is a PATH to pipeline-config.json or
// projects.json outside the repo and the temp folder. A name used as a search pattern is not a path.
const PATTERN_FIRST = new Set(['select-string', 'sls', 'grep', 'rg', 'findstr']);
const PATTERN_FLAG = /^-(pattern|e|regexp|simplematch)$/i;
const APPDATA_AITIARCH = /(%appdata%|\$env:appdata|appdata[\\/]roaming)[\\/]+aitiarch/i;
function readSettingsAsk(seg, exe, cwd, tmpRef) {
  const t = sh.tokens(seg.replace(/^[\s(]*&?\s*/, '')).slice(1);
  const hasPatternFlag = t.some((x) => PATTERN_FLAG.test(x));
  const realAppData = process.env.APPDATA ? path.join(process.env.APPDATA, 'aitiarch').toLowerCase() : null;
  let seenPositional = false;
  for (let i = 0; i < t.length; i++) {
    const tok = t[i];
    if (tok.startsWith('-')) continue;
    const afterValueFlag = i > 0 && t[i - 1].startsWith('-');
    if (afterValueFlag && PATTERN_FLAG.test(t[i - 1])) continue;
    const firstPositional = !seenPositional && !afterValueFlag;
    if (!afterValueFlag) seenPositional = true;
    if (PATTERN_FIRST.has(exe) && firstPositional && !hasPatternFlag) continue;
    const norm = tok.replace(/\//g, '\\');
    const inAppData = APPDATA_AITIARCH.test(norm) || (realAppData && norm.toLowerCase().includes(realAppData));
    if (!inAppData && !P.SETTINGS_NAME.test(path.basename(norm.replace(/\\/g, path.sep)))) continue;
    if (!inAppData) {
      if (tmpRef.test(tok)) continue;
      const abs = path.resolve(cwd, tok);
      const bare = !/[\\/]/.test(tok);
      if ((P.insideRepo(abs) || P.insideTmp(abs)) && (!bare || fs.existsSync(abs))) continue;
    }
    needsOwner('This reads ' + tok + '. If it is the real pipeline-config.json or projects.json it is the owner\'s; use a temp copy and AITIARCH_CONFIG_DIR.');
  }
}

function checkRealConfig(tool, input, cmd, cwd) {
  const home = os.homedir();
  const codexDir = path.join(home, '.codex'), kiroDir = path.join(home, '.kiro');
  if (cmd === null) {
    const write = P.WRITE_TOOLS.test(tool);
    for (const p of P.collectPaths(input, '', [])) {
      const abs = path.resolve(cwd, P.expandHome(p));
      if (P.inside(abs, codexDir)) block('~/.codex is off limits (it holds the owner\'s Codex login and settings): ' + p);
      if (P.inside(abs, kiroDir)) { if (write) needsOwner('This writes under ~/.kiro (global Kiro settings), which the agent does not change'); continue; }
      if (P.insideRepo(abs) || P.insideTmp(abs)) continue;
      const base = path.basename(abs);
      if (P.SETTINGS_NAME.test(base)) block('the real ' + base + ' is the owner\'s. Use a copy in a temp folder and AITIARCH_CONFIG_DIR: ' + p);
      if (P.CREDENTIAL_NAME.test(base)) block('credential file, never read or write it: ' + p);
    }
    return;
  }
  cmd = P.expandHome(cmd); // ~, $HOME, $env:USERPROFILE, %USERPROFILE% become the real home folder
  const homeRef = '(~|\\$env:userprofile|\\$\\{?home\\}?|%userprofile%)';
  const tmpRef = /\$env:(temp|tmp)|gettemppath|appdata\\local\\temp|%temp%|mkdtemp|tmpdir/i;
  for (const seg of sh.allSegments(cmd)) {
    const { exe } = sh.exeOf(seg);
    const g = sh.gitOf(seg, cwd);
    const readOnly = P.READ_ONLY_EXES.has(exe) || (g && P.READ_ONLY_GIT.has(g.sub));
    const low = seg.toLowerCase().replace(/\//g, '\\');
    if (low.includes(codexDir.toLowerCase()) || new RegExp(homeRef + '\\\\\\.codex').test(low)) {
      block('~/.codex is off limits (it holds the owner\'s Codex login and settings).');
    }
    if (!readOnly && (low.includes(kiroDir.toLowerCase()) || new RegExp(homeRef + '\\\\\\.kiro').test(low))) {
      needsOwner('This command touches ~/.kiro (global Kiro settings), which the agent does not change');
    }
    if (!readOnly && /(pipeline-config|projects)\.json/i.test(seg) && !tmpRef.test(seg)) {
      needsOwner('This mentions the pipeline-config.json or projects.json. If it is the real one it must not be touched; use a temp copy and AITIARCH_CONFIG_DIR.');
    }
    if (readOnly) readSettingsAsk(seg, exe, cwd, tmpRef);
    for (const t of sh.tokens(seg)) {
      if (!/[\\/]/.test(t)) continue;
      const base = path.basename(t.replace(/\//g, '\\').replace(/\\/g, path.sep));
      if (!P.CREDENTIAL_NAME.test(base)) continue;
      const abs = path.resolve(cwd, t);
      if (P.insideRepo(abs) || P.insideTmp(abs)) continue;
      needsOwner('This names a credential file outside the repo: ' + t + '. These are never read or written by the agent.');
    }
  }
}
