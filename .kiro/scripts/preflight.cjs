// Read-only state report for the repo. Usage: node .kiro/scripts/preflight.cjs [--brief]
//   default  full report; exit 1 when something is wrong (wrong branch, protected or never-publish file staged, an attribution trailer in HEAD)
//   --brief  a few lines for the SessionStart hook; always exit 0 (its stdout becomes context)
// It runs only read-only git commands and changes nothing.
'use strict';
const { execFileSync } = require('child_process');
const P = require('./lib/policy.cjs');

const brief = process.argv.includes('--brief');
const git = (...a) => { try { return execFileSync('git', ['-C', P.REPO, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };

const branch = git('branch', '--show-current').trim();
const staged = git('diff', '--cached', '--name-only', '-z').split('\0').filter(Boolean);
const badStaged = staged.filter((n) => P.isNeverStage(P.relInRepo(n)));
const status = git('status', '--short').split(/\r?\n/).filter(Boolean);
const untracked = status.filter((l) => l.startsWith('??')).map((l) => l.slice(3));
const head = git('log', '-1', '--format=%h %s%n%b').trim();
const trailer = P.ATTRIBUTION.test(git('log', '-1', '--format=%B'));
const upstream = git('rev-list', '--left-right', '--count', '@{upstream}...HEAD').trim().split(/\s+/);
const problems = [];
if (branch !== P.BRANCH) problems.push('on "' + (branch || 'detached HEAD') + '", expected "' + P.BRANCH + '"');
if (badStaged.length) problems.push('staged, must not be committed: ' + badStaged.join(', '));
if (trailer) problems.push('HEAD message has an attribution trailer');

const lines = [
  'Repo state: branch ' + (branch || '?') + ', ' + staged.length + ' staged, ' + status.length + ' changed or untracked' +
    (upstream.length === 2 ? ', ' + upstream[1] + ' ahead / ' + upstream[0] + ' behind upstream (not pushed by the agent)' : ''),
  'HEAD: ' + head.split('\n')[0],
  problems.length ? 'PROBLEMS: ' + problems.join('; ') : 'No staged protected files, branch is right.',
];

if (brief) {
  lines.push('Reminders: stage explicit paths only; never git add -A/./stash -u/clean; no push without approval; no attribution trailer; synthetic data and fake providers only; AITIARCH_CONFIG_DIR must be an empty temp folder; protected untracked files stay untouched.');
  console.log(lines.join('\n'));
  process.exit(0);
}

console.log(lines.join('\n'));
if (untracked.length) console.log('\nUntracked (' + untracked.length + '), review before any commit:\n  ' + untracked.slice(0, 25).join('\n  ') + (untracked.length > 25 ? '\n  ...' : ''));
if (staged.length) console.log('\nStaged:\n  ' + staged.slice(0, 40).join('\n  '));
process.exit(problems.length ? 1 : 0);
