// Small shell-text helpers shared by the Kiro guard scripts (guard-more.cjs, preflight.cjs).
// They are a guard, not a parser: they split on ; & | and newlines outside quotes, and unwrap powershell/pwsh/cmd/bash -c "...".
'use strict';

function segments(cmd) {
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

/** The executable name of a segment: no folder, no .exe/.cmd/.ps1, lower case. Leading ( and & are ignored. */
function exeOf(seg) {
  const t = tokens(seg.replace(/^[\s(]*&?\s*/, ''));
  if (!t.length) return { exe: '', args: [] };
  const exe = t[0].replace(/^.*[\\/]/, '').toLowerCase().replace(/\.(exe|cmd|ps1|bat)$/, '');
  return { exe, args: t.slice(1) };
}

/** For a git segment: the sub-command, its args, and the directory (honours -C). Returns null when the segment is not git. */
function gitOf(seg, cwd) {
  const { exe, args } = exeOf(seg);
  if (exe !== 'git') return null;
  let i = 0, dir = cwd;
  while (i < args.length && args[i].startsWith('-')) {
    if (args[i] === '-C') { dir = require('path').resolve(dir, args[i + 1] || '.'); i += 2; }
    else if (['-c', '--git-dir', '--work-tree', '--namespace'].includes(args[i])) i += 2;
    else i += 1;
  }
  return { sub: (args[i] || '').toLowerCase(), args: args.slice(i + 1), dir };
}

/** Targets of > and >> redirections in a segment (a leading & as in 2>&1 is not a target). */
function redirectTargets(seg) {
  const out = [];
  const re = /(?:^|\s)\d?>{1,2}\s*("[^"]+"|'[^']+'|[^\s|;&>"'][^\s|;&]*)/g;
  let m;
  while ((m = re.exec(seg))) out.push(m[1].replace(/^["']|["']$/g, ''));
  return out;
}

module.exports = { segments, tokens, unwrap, allSegments, exeOf, gitOf, redirectTargets };
