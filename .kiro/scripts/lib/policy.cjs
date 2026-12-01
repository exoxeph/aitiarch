// The repository's standing rules as data, so the guards, the preflight and the self-test agree.
// Source: AGENTS.md (hard rules 1 to 9) and the rules the owner gave during the Kiro session.
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');

const REPO = path.resolve(__dirname, '..', '..', '..');
const BRANCH = 'ui-remodel';

/** Path relative to the repo, forward slashes, lower case. null when the path is outside the repo. */
function relInRepo(p, cwd) {
  const abs = path.resolve(cwd || REPO, String(p));
  const r = path.relative(REPO, abs);
  if (!r || r.startsWith('..') || path.isAbsolute(r)) return null;
  return r.split(path.sep).join('/').toLowerCase();
}

function realOf(p) { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }
const norm = (p) => path.resolve(p).toLowerCase().replace(/[\\/]+$/, '');
function inside(child, parent) {
  const c = norm(child), p = norm(parent);
  return c === p || c.startsWith(p + path.sep);
}
const insideTmp = (p) => inside(p, os.tmpdir()) || inside(realOf(p), realOf(os.tmpdir()));
const insideRepo = (p) => inside(p, REPO);

// AGENTS.md rule 6 plus the two files that must stay unedited. Never edited, moved, deleted, staged or committed.
const EDIT_PROTECTED = [
  /^cleanup-[^/]*\.md$/,
  /^docs\/provider-hardening-plan\.md$/,
  /^(prototype|spike)(\/|$)/,
  /^ui\/test\/anchoring-holdout\/[^/]*\.zip$/,
  /^future plan\.md$/,
  /^(brief|aitiarch-ui-spec)\.md$/,
];
// Kept on disk but never published: staging one would put it back in the repo.
const NEVER_STAGE_EXTRA = [
  /^(notes|notes\.private|archive|journey|claude)\.md$/,
  /^docs\/(?!try-it\.md$)[^/]+\.md$/,
  /^docs\/(eval|superpowers)(\/|$)/,
  /^bash\.exe\.stackdump$/,
  /^slice-screenshots(\/|$)/,
  /^\.impeccable(\/|$)/,
  /^ui\/\.impeccable(\/|$)/,
];
const isEditProtected = (rel) => !!rel && EDIT_PROTECTED.some((r) => r.test(rel));
const isNeverStage = (rel) => !!rel && (isEditProtected(rel) || NEVER_STAGE_EXTRA.some((r) => r.test(rel)));

// Executables that call a model provider. A real call needs the owner's approval for that call (AGENTS.md rule 1).
const PROVIDER_EXES = new Set(['claude', 'codex', 'kiro-cli', 'gemini']);
const PROVIDER_SAFE_FLAG = /^(--version|-v|-V|--help|-h)$/;
const PROVIDER_HOSTS = /(api\.anthropic\.com|api\.openai\.com|chatgpt\.com\/backend|generativelanguage\.googleapis\.com|api\.kiro\.dev)/i;

// The owner asked for no attribution trailer in commits.
const ATTRIBUTION = /co-authored-by\s*:|generated\s+(with|by)\b|\u{1F916}/iu;

const CREDENTIAL_NAME = /^(credentials[^/\\]*|\.credentials\.json|auth\.json|id_rsa|id_ed25519|\.env(\..*)?|\.npmrc|\.netrc|.*\.pem|.*\.key)$/i;
const SETTINGS_NAME = /^(pipeline-config|projects)\.json$/i;

const WRITE_TOOLS = /^(fs_write|fs_append|str_replace|delete_file|semantic_rename|smart_relocate|write|edit|create|apply_patch|strreplace)/i;
const READ_ONLY_EXES = new Set(['get-content', 'gc', 'cat', 'type', 'get-childitem', 'gci', 'ls', 'dir', 'test-path', 'select-string', 'get-item', 'gi', 'get-itemproperty', 'rg', 'grep', 'findstr', 'where', 'get-command', 'echo', 'write-output', 'write-host']);
const READ_ONLY_GIT = new Set(['grep', 'log', 'diff', 'show', 'status', 'ls-files', 'blame', 'check-ignore', 'rev-parse', 'branch', 'remote', 'cat-file', 'shortlog', 'describe', 'reflog']);
// Copy commands only write their destination; reading a protected file as a copy source is allowed.
const COPY_EXES = new Set(['copy-item', 'cpi', 'cp', 'copy', 'xcopy', 'robocopy']);
// Downloaders write the file named by -OutFile / -o / --output / -O.
const DOWNLOAD_EXES = new Set(['curl', 'wget', 'invoke-webrequest', 'iwr', 'invoke-restmethod', 'irm']);
const WRITE_EXES = new Set(['remove-item', 'ri', 'rm', 'del', 'erase', 'rd', 'rmdir', 'rimraf', 'move-item', 'mi', 'mv', 'move', 'rename-item', 'rni', 'ren', 'set-content', 'sc', 'add-content', 'ac', 'out-file', 'clear-content', 'new-item', 'ni', 'tee-object', 'tee', ...COPY_EXES, ...DOWNLOAD_EXES]);

// Expand ~, $HOME, $env:USERPROFILE and %USERPROFILE% to the home folder so path checks see the real path.
// Text only: a path built from other variables or string pieces is still not seen.
function expandHome(s) {
  const home = os.homedir();
  return String(s)
    .replace(/\$\{env:userprofile\}|\$env:userprofile|%userprofile%|\$\{home\}|\$home(?![A-Za-z0-9_])/gi, () => home)
    .replace(/(^|[\s"'=(])~(?=[\\/\s"']|$)/g, (m, pre) => pre + home);
}

// Command text that hides what runs: command substitution, backticks, iex / Invoke-Expression, Start-Process, -EncodedCommand / -enc.
const OBFUSCATED = /\$\(|`|\b(iex|invoke-expression|start-process)\b|(^|\s)-enc(odedcommand)?(?=[\s:]|$)/i;

function collectPaths(v, key, out) {
  if (typeof v === 'string') { if (/path|file|pattern|folder|dir/i.test(key || '')) out.push(v); }
  else if (Array.isArray(v)) v.forEach((x) => collectPaths(x, key, out));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) collectPaths(v[k], k, out);
  return out;
}

module.exports = {
  REPO, BRANCH, relInRepo, inside, insideTmp, insideRepo, norm,
  isEditProtected, isNeverStage, expandHome, OBFUSCATED, COPY_EXES, DOWNLOAD_EXES, PROVIDER_EXES, PROVIDER_SAFE_FLAG, PROVIDER_HOSTS, ATTRIBUTION,
  CREDENTIAL_NAME, SETTINGS_NAME, WRITE_TOOLS, READ_ONLY_EXES, READ_ONLY_GIT, WRITE_EXES, collectPaths,
};
