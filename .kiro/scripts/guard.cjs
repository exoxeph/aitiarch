// PreToolUse guard for Kiro. Usage: node .kiro/scripts/guard.cjs <git|delete|notebook|appdata>
// Reads the hook event JSON on stdin. Exit 2 blocks the tool call (reason on stderr).
// Any internal error exits 1 (non-blocking), so a bug here never wedges the session.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const mode = process.argv[2];
const REPO = path.resolve(__dirname, '..', '..');
const norm = (p) => path.resolve(p).toLowerCase().replace(/[\\/]+$/, '');
const inside = (child, parent) => {
  const c = norm(child), p = norm(parent);
  return c === p || c.startsWith(p + path.sep);
};

function block(reason) {
  process.stderr.write('BLOCKED by .kiro guard (' + mode + '): ' + reason + '\n');
  process.exit(2);
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  try {
    run(JSON.parse(raw.replace(/^\uFEFF/, '')));
  } catch (e) {
    process.stderr.write('guard error (not blocking): ' + e.message + '\n');
    process.exit(1);
  }
});

function run(ev) {
  const cwd = ev.cwd || REPO;
  const input = ev.tool_input || {};
  const cmd = typeof input.command === 'string' ? input.command : null;
  if (mode === 'git' || mode === 'delete') {
    if (cmd === null) return;
    return mode === 'git' ? checkGit(cmd, cwd) : checkDelete(cmd, cwd);
  }
  if (mode === 'notebook') return checkNotebook(input, cmd, cwd);
  if (mode === 'appdata') return checkAppdata(ev.tool_name || '', input, cmd, cwd);
  throw new Error('unknown mode ' + mode);
}

// ---- shell parsing helpers -------------------------------------------------
function segments(cmd) {
  // Split on ; & | and newlines, outside of quotes. Good enough for a guard.
  const out = [];
  let cur = '', q = null;
  for (const ch of cmd) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (';&|\r\n'.includes(ch)) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}
function tokens(seg) {
  const t = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(seg))) t.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
  return t;
}
function unwrap(seg) {
  // powershell/pwsh/cmd -c "..." wrappers: re-scan the inner string
  const t = tokens(seg);
  const exe = (t[0] || '').toLowerCase().replace(/\.exe$/, '');
  if (['powershell', 'pwsh', 'cmd', 'bash', 'sh'].includes(exe)) {
    const i = t.findIndex((x) => /^-(c|command)$|^\/c$|^-lc$/i.test(x));
    if (i >= 0) return t.slice(i + 1).join(' ');
  }
  return null;
}
function allSegments(cmd, depth = 0) {
  const res = [];
  for (const s of segments(cmd)) {
    res.push(s);
    const inner = depth < 3 ? unwrap(s) : null;
    if (inner) res.push(...allSegments(inner, depth + 1));
  }
  return res;
}

// ---- git commit implicit staging -------------------------------------------
// True if the args contain -a / -A (alone or inside a short cluster such as -am)
// or --all (including git's unique abbreviation --al). Values of options like
// -m "-a" or -ma (= -m with value "a") are not flags.
const COMMIT_SHORT_WITH_VALUE = 'mFCctSu'; // letters that consume the rest of the cluster / next arg
const COMMIT_LONG_WITH_VALUE = /^--(message|file|reuse-message|reedit-message|fixup|squash|author|date|template|cleanup|gpg-sign|untracked-files|trailer|pathspec-from-file)$/;
function commitStagesImplicitly(args) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') return false; // everything after is a path
    if (!a.startsWith('-') || a === '-') continue;
    if (a.startsWith('--')) {
      if (/^--al(l)?$/.test(a)) return true;
      if (COMMIT_LONG_WITH_VALUE.test(a)) i++; // next arg is its value
      continue;
    }
    // short cluster
    for (let k = 1; k < a.length; k++) {
      const c = a[k];
      if (c === 'a' || c === 'A') return true;
      if (COMMIT_SHORT_WITH_VALUE.includes(c)) {
        if (k === a.length - 1 && 'mFCct'.includes(c)) i++; // value is the next arg
        break; // rest of the cluster is the value
      }
    }
  }
  return false;
}

// ---- git -------------------------------------------------------------------
function checkGit(cmd, cwd) {
  for (const seg of allSegments(cmd)) {
    const t = tokens(seg.replace(/^[\s(]*&?\s*/, ''));
    if (!t.length || !/^git(\.exe)?$/i.test(path.basename(t[0]))) continue;
    // skip global options
    let i = 1, repoDir = cwd;
    while (i < t.length && t[i].startsWith('-')) {
      if (t[i] === '-C') { repoDir = path.resolve(repoDir, t[i + 1] || '.'); i += 2; }
      else if (t[i] === '-c' || t[i] === '--git-dir' || t[i] === '--work-tree' || t[i] === '--namespace') i += 2;
      else i += 1;
    }
    const sub = (t[i] || '').toLowerCase();
    const args = t.slice(i + 1);
    const flags = args.filter((a) => a.startsWith('-'));
    const rest = args.filter((a) => !a.startsWith('-') || a === '--');
    if (sub === 'push') block('git push is not allowed (no push without approval).');
    if (sub === 'clean') block('git clean is not allowed.');
    if (sub === 'reset' && flags.some((f) => f === '--hard')) block('git reset --hard is not allowed.');
    if (sub === 'worktree' && args.some((a) => a.toLowerCase() === 'remove')) block('git worktree remove is not allowed (junctions into node_modules can empty the real folder).');
    if (sub === 'config' && args.some((a) => /^core\.bare$/i.test(a))) block('git config core.bare is not allowed.');
    if (sub === 'commit' && commitStagesImplicitly(args)) block('git commit -a/--all/-A stages implicitly. Stage explicit paths with git add, then git commit.');
    if (sub === 'add') {
      if (flags.some((f) => /^(-A|--all|-u|--update)$/.test(f))) block('git add with -A/--all/-u is not allowed. Stage explicit file paths.');
      if (flags.some((f) => /^-[a-zA-Z]*A[a-zA-Z]*$/.test(f))) block('git add -A (combined flag) is not allowed.');
      const paths = rest.filter((a) => a !== '--');
      if (!paths.length) continue; // nothing staged (e.g. --help)
      for (const p of paths) {
        const clean = p.replace(/^:\(.*?\)/, '').replace(/^:[/!^]*/, '');
        if (/^[.*]$/.test(clean) || /^\.[\\/]?$/.test(clean) || /[*?\[]/.test(clean) || /[\\/]$/.test(clean) || clean === '' )
          block('git add of "." , a glob, or a folder is not allowed: ' + p);
        let isDir = false;
        try { isDir = fs.statSync(path.resolve(repoDir, clean)).isDirectory(); } catch (_) { /* missing file: not a dir */ }
        if (isDir) block('git add of a whole folder is not allowed: ' + p);
      }
    }
  }
}

// ---- recursive deletes -----------------------------------------------------
const DEL_CMDS = new Set(['remove-item', 'ri', 'rm', 'del', 'erase', 'rd', 'rmdir', 'rimraf']);
function checkDelete(cmd, cwd) {
  for (const seg of allSegments(cmd)) {
    const t = tokens(seg.replace(/^[\s(]*&?\s*/, ''));
    if (!t.length) continue;
    const exe = path.basename(t[0]).toLowerCase().replace(/\.(exe|cmd|ps1)$/, '');
    // find-based or robocopy /mir are out of scope; also catch `cmd /c rd /s`
    if (!DEL_CMDS.has(exe)) continue;
    const args = t.slice(1);
    const recursive = args.some((a) =>
      /^-recurse$/i.test(a) || /^-r$/i.test(a) || /^-[a-z]*r[a-z]*$/i.test(a) && exe !== 'remove-item' && exe !== 'ri' ||
      /^\/s$/i.test(a) || /^--recursive$/i.test(a)) || exe === 'rimraf';
    if (!recursive) continue;
    const skipVal = new Set(['-include', '-exclude', '-filter', '-credential', '-stream']);
    const targets = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (/^-(path|literalpath)$/i.test(a)) { targets.push(args[++i] || ''); continue; }
      if (skipVal.has(a.toLowerCase())) { i++; continue; }
      if (a.startsWith('-') || /^\/[a-z]$/i.test(a)) continue;
      targets.push(a);
    }
    if (!targets.length) block('recursive delete with no resolvable target.');
    for (const raw of targets) {
      for (const one of raw.split(',')) {
        const p = one.trim();
        if (/[$`%]|\(|\)/.test(p)) block('recursive delete target uses a variable or expression, cannot verify it is inside the repo: ' + p);
        const abs = path.resolve(cwd, p.replace(/[*?].*$/, ''));
        if (!inside(abs, REPO)) block('recursive delete outside the repo: ' + abs);
        if (/(^|[\\/])node_modules([\\/]|$)/i.test(abs) ) block('recursive delete of node_modules is not allowed: ' + abs);
        if (norm(abs) === norm(REPO) || norm(abs) === norm(path.join(REPO, '.git'))) block('recursive delete of the repo root or .git is not allowed.');
      }
    }
  }
}

// ---- path collection for file tools ---------------------------------------
function collectPaths(v, key, out) {
  if (typeof v === 'string') { if (/path|file|pattern|folder|dir/i.test(key || '')) out.push(v); }
  else if (Array.isArray(v)) v.forEach((x) => collectPaths(x, key, out));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) collectPaths(v[k], k, out);
  return out;
}

// ---- notebook.md -----------------------------------------------------------
function checkNotebook(input, cmd, cwd) {
  if (cmd !== null) {
    if (/notebook\.md/i.test(cmd)) block('any shell command mentioning notebook.md is blocked. Use a temp copy via a fixture helper.');
    return;
  }
  for (const p of collectPaths(input, '', [])) {
    if (!/notebook\.md/i.test(p)) continue;
    const abs = path.resolve(cwd, p);
    if (path.basename(abs).toLowerCase() === 'notebook.md' || /notebook\.md/i.test(p)) {
      // Copies in the OS temp folder are fine (AGENTS.md rule 2).
      if (path.basename(abs).toLowerCase() === 'notebook.md' && inside(abs, os.tmpdir())) continue;
      block('notebook.md is off limits (read or write): ' + p);
    }
  }
}

// ---- %APPDATA%\aitiarch ----------------------------------------------------
const WRITE_TOOLS = /^(fs_write|fs_append|str_replace|delete_file|semantic_rename|smart_relocate|write|edit|create|apply_patch|strreplace)/i;
const READ_ONLY_CMDS = new Set(['get-content', 'gc', 'cat', 'type', 'get-childitem', 'gci', 'ls', 'dir', 'test-path', 'select-string', 'get-item', 'gi', 'get-itemproperty']);
function checkAppdata(tool, input, cmd, cwd) {
  const root = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'aitiarch');
  if (cmd !== null) {
    const mentions = /(%APPDATA%|\$env:APPDATA|\$\{env:APPDATA\}|AppData[\\/]+Roaming)[\\/]+aitiarch/i.test(cmd) ||
      cmd.toLowerCase().replace(/\//g, '\\').includes(root.toLowerCase());
    if (!mentions) return;
    for (const seg of allSegments(cmd)) {
      const first = (tokens(seg)[0] || '').toLowerCase();
      if (READ_ONLY_CMDS.has(first)) continue;
      if (/aitiarch/i.test(seg) && /appdata|%appdata%/i.test(seg)) block('writes under %APPDATA%\\aitiarch are blocked: ' + seg.slice(0, 120));
    }
    return;
  }
  if (!WRITE_TOOLS.test(tool)) return;
  for (const p of collectPaths(input, '', [])) {
    if (inside(path.resolve(cwd, p), root)) block('writes under %APPDATA%\\aitiarch are blocked: ' + p);
  }
}
