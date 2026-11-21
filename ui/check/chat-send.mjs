// Chat sends a real message through the REAL provider code (spawn, stream parser, isolation canary) against a fake Claude CLI:
//  1. a CLI that emits what the installed Claude CLI really emits with partial messages (a status event, a thinking block) gets its reply streamed;
//  2. a failing CLI shows a specific reason in words, not the one generic sentence.
// Synthetic note, fake CLI, no live provider call. Run: BATCH2A_OUTPUT=<dir outside the repo> node check/chat-send.mjs   (after `vite build`)
import './config-isolation.mjs'; // first: an empty temp config folder, never the machine's real one
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { Store } from '../server/store.ts';
import { NoteWatcher } from '../server/watch.ts';
import { createApp } from '../server/http.ts';
import { createProvider, prepareRequest } from '../server/providers/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.env.BATCH2A_OUTPUT ?? '');
assert(process.env.BATCH2A_OUTPUT && !out.toLowerCase().startsWith(path.resolve(here, '..', '..').toLowerCase()), 'Output must be outside repo');
const script = path.join(here, '..', 'test', 'fixtures', 'provider-cli.mjs');
const GENERIC = 'Claude could not complete this request. No retry was made.';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const external = [];

async function inApp(scenario, run) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'aitiarch-chat-send-'));
  await writeFile(path.join(root, 'fixture.md'), '# Chat fixture\n\nA unique selected sentence.\n');
  // The real provider code, wrapped only to record exactly what it would send to the CLI (prepareRequest is the function invoke() calls).
  const captured = [];
  const real = createProvider({ provider: 'claude', contract: 'claude-canary-2.1.205', command: process.execPath, prefixArgs: [script, scenario, path.join(root, 'record'), 'claude'], failureLog: { write: async () => {} } });
  const provider = { name: real.name, checkAvailability: real.checkAvailability, invoke: (r, o) => { captured.push(prepareRequest(r)); return real.invoke(r, o); } };
  const store = await Store.open(root), watcher = new NoteWatcher(store), app = createApp({ store, watcher, distDir: path.join(here, '../dist'), provider });
  try {
    const url = `http://127.0.0.1:${await app.listen(0)}/?debug=1`;
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });
    await page.addInitScript(() => localStorage.setItem('aitiarch.review-before-send', '1'));
    await page.goto(url); await page.waitForSelector('.cm-editor');
    const panel = page.locator('#chat-panel');
    await page.getByRole('button', { name: /^Chat/ }).click(); await panel.waitFor();
    await page.waitForFunction(() => { const t = document.querySelector('.chat-composer textarea'); return t && !t.disabled; });
    const composer = panel.getByRole('textbox', { name: 'Message Aitiarch AI' });
    await composer.fill('What does the fixture say?'); await composer.press('Enter');
    const review = panel.getByRole('region', { name: 'What will be sent' }); await review.waitFor();
    await review.getByRole('button', { name: 'Send to Claude', exact: true }).click();
    await run({ page, panel, captured });
    await context.close();
  } finally { watcher.stop(); await app.close(); await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}

try {
  // 1. The reply streams in, even though the CLI sends a status event and a thinking block first.
  // The second CLI sends the thinking delta the way the real one does on the owner's machine: with a signature, an index and counters.
  for (const ok of ['verified-chat-real-stream', 'verified-chat-thinking-extras']) await inApp(ok, async ({ page, panel, captured }) => {
    const reply = panel.locator('.chat-ai').last();
    // First the text streams in plainly (with a Stop button); when the reply is complete it is formatted and offers Add to note.
    await page.waitForFunction(() => /real-shape reply/.test(document.querySelector('#chat-panel .chat-ai')?.textContent ?? ''));
    await panel.locator('.chat-ai:not(.chat-streaming) .chat-add').waitFor();
    const shown = (await reply.innerText()).replace(/\s+/g, ' ');
    assert.match(shown, /Synthetic real-shape reply\./, `the streamed reply is on the page (saw: ${shown.slice(0, 120)})`);
    assert.equal(await panel.locator('.chat-error').count(), 0, 'no error is shown');
    assert(!(await panel.innerText()).includes('could not complete'), 'and nothing says the call failed');
    assert(!(await panel.innerText()).includes('private reasoning'), 'the model\'s private reasoning never reaches the page');
    assert(!(await page.content()).includes('SECRET-THINKING-TEXT-42'), 'thinking text is nowhere on the page, not even hidden');
    // "This note" is on by default: the note text must be in the request that went to the provider.
    await panel.getByRole('button', { name: /^Context/ }).click(); await panel.getByRole('button', { name: /^This note/ }).waitFor();
    assert.equal(captured.length, 1, 'one request reached the provider');
    assert(captured[0].data.note.includes('A unique selected sentence.'), 'the note text reached the provider');
    assert.match(captured[0].instruction, /"note" field of the data/, 'and the request says where the note is');
    assert.equal(await panel.locator('.chat-unstructured').count(), 0, 'a structured reply carries no unstructured label');
    await page.screenshot({ path: path.join(out, `chat-send-ok-${ok}.png`) });
  });

  // 1b. A reply in plain prose is shown, quietly labelled, with no claims; JSON the model wrapped in prose or a fence is extracted as a normal reply.
  await inApp('verified-chat-reply-prose', async ({ page, panel, captured }) => {
    await panel.locator('.chat-ai:not(.chat-streaming) .chat-add').waitFor();
    assert.match((await panel.locator('.chat-ai').last().innerText()).replace(/\s+/g, ' '), /budget is 40 dollars in one place and 60 in another/, 'the prose reply is shown');
    // This note is sent and the reply has no claims block: the reply says so in words, with Ask again (through the review).
    assert.match((await panel.locator('.chat-citation').innerText()).trim(), /^This reply did not say whether it used your note/, 'with the plain citation label');
    // One Ask again button per reply, not two: the default chat mode (Plan with me) also flags this reply for not ending with a question, and that line carries the button.
    assert.equal(await panel.locator('.chat-ai').last().getByRole('button', { name: 'Ask again' }).count(), 1, 'and one Ask again button');
    assert.match((await panel.locator('.chat-contract').innerText()).trim(), /^⚠ Not what Plan with me asks for: it does not end with a question\./, 'and the contract line for the default mode');
    assert.equal(await panel.locator('.chat-unstructured').count(), 0, 'and no unstructured label any more');
    assert.equal(await panel.locator('.chat-error').count(), 0, 'and it is not an error');
    await page.screenshot({ path: path.join(out, 'chat-send-citation-label.png') });
    // Ask again goes through the review like any message.
    await panel.locator('.chat-ai').last().getByRole('button', { name: 'Ask again' }).click();
    await panel.getByRole('region', { name: 'What will be sent' }).waitFor();
    assert.equal(captured.length, 1, 'Ask again sent nothing before the review');
  });
  await inApp('verified-chat-claims-badsource', async ({ page, panel }) => {
    // 1c. Claims whose source id is invalid are listed in words with their quotes, never dropped (stage 5). Here the quotes are not in this short note either.
    await panel.locator('.chat-ai:not(.chat-streaming) .chat-add').waitFor();
    const claims = panel.locator('.chat-claims'); await claims.waitFor();
    assert.equal(await claims.evaluate((d) => d.open), true, 'the list is open by itself when some claim needs a look');
    const items = (await claims.locator('.claim-chips li').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    assert.equal(items.length, 5, `all five claims are one chip each (saw ${items.length})`);
    assert.equal(items.filter((t) => /No valid source$/.test(t)).length, 4, 'four say "No valid source"');
    assert(items.every((t) => t.startsWith('AI ')), 'every chip carries the AI mark');
    assert.match(items[0], /Quote not found$/, 'the claim with a valid id that is not in the note says so');
    assert.match(await panel.locator('.chat-ai').last().innerText(), /Several points\./, 'the reply itself is shown');
    await page.screenshot({ path: path.join(out, 'chat-send-claims-no-valid-source.png') });
  });

  // 1d. The reply is rendered as Markdown WHILE it streams, by the same component as the Investigate answer (LiveMarkdown): every animation frame is recorded, and no raw
  // ** or backtick is ever in the DOM text, nothing is rendered twice in one frame, and the formatted reply when it ends is what the last streamed frame showed.
  await inApp('verified-chat-reply-markdown', async ({ page, panel }) => {
    await page.evaluate(() => {
      const rec = window.__chatRec = { snaps: [], batches: [], done: false }; let batches = 0, observed = null, observer = null, seen = false;
      const tick = () => {
        const live = document.querySelector('#chat-panel .chat-streaming .reply-markdown'), done = [...document.querySelectorAll('#chat-panel .chat-ai:not(.chat-streaming) .reply-markdown')].at(-1);
        if (live) {
          seen = true;
          if (live !== observed) { observer?.disconnect(); observer = new MutationObserver(() => { batches++; }); observer.observe(live, { childList: true, subtree: true, characterData: true, attributes: true }); observed = live; }
          rec.snaps.push({ running: true, html: live.innerHTML, text: live.innerText, caret: !!document.querySelector('#chat-panel .chat-streaming .chat-caret') }); rec.batches.push(batches); batches = 0;
        } else if (seen && done) { rec.snaps.push({ running: false, html: done.innerHTML, text: done.innerText }); rec.done = true; return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.waitForFunction(() => window.__chatRec.done, null, { timeout: 30000 });
    const rec = await page.evaluate(() => window.__chatRec), live = rec.snaps.filter((s) => s.running), fin = rec.snaps.at(-1);
    assert(live.length > 20, `the reply was captured while streaming (${live.length} frames)`);
    assert(new Set(live.map((s) => s.html)).size >= 12, 'the rendered reply changed many times as it streamed');
    const raw = rec.snaps.filter((s) => /\*\*|`|~~|\]\(/.test(s.text) || /^\s*(?:[-*+]|\d+[.)]|>|#{1,6})\s*$/m.test(s.text)).map((s) => JSON.stringify(s.text.slice(-60)));
    assert.deepEqual(raw, [], 'no raw ** or backtick, and no lone list marker, ever appeared while the reply streamed: ' + raw.slice(0, 3).join(' | '));
    assert(live.some((s) => /<strong>/.test(s.html) && /<code>/.test(s.html) && /<li>/.test(s.html) && /<pre/.test(s.html)), 'bold, code, a list and a code block were formatted while streaming');
    assert(live.every((s) => s.caret), 'the caret shows while it streams');
    assert.equal(live.at(-1).html, fin.html, 'the formatted reply after the end is what the last streamed frame showed');
    assert(Math.max(...rec.batches) <= 1, 'the reply re-rendered at most once per animation frame (most in one frame: ' + Math.max(...rec.batches) + ')');
    assert.equal(await panel.locator('.chat-ai a').count(), 0, 'links are never clickable');
    await page.screenshot({ path: path.join(out, 'chat-send-markdown-stream.png') });
  });

  for (const wrapped of ['verified-chat-reply-wrapped', 'verified-chat-reply-fenced']) await inApp(wrapped, async ({ panel }) => {
    await panel.locator('.chat-ai:not(.chat-streaming) .chat-add').waitFor();
    // JSON wrapped in prose or a fence is no longer extracted: the reply is shown exactly as written, JSON included, and it is not an error.
    assert.match((await panel.locator('.chat-ai').last().innerText()).replace(/\s+/g, ' '), /"answer":\s*"Yes: 40 vs 60\."/, `${wrapped}: shown as written, JSON included`);
    assert.equal(await panel.locator('.chat-error').count(), 0, `${wrapped}: and it is not an error`);
    assert.equal(await panel.locator('.chat-unstructured').count(), 0, `${wrapped}: and no unstructured label`);
  });

  // 2. Failures say why, in words, and keep "No retry was made." and Dismiss.
  const failing = [
    ['verified-chat-flag-rejected', [/--include-partial-messages/, /does not accept/i]],
    ['verified-chat-login', [/sign in|log in/i]],
    ['verified-chat-exit', [/exit code 3/, /boom: something broke/]],
    // An event kind Aitiarch has never seen is not fatal on its own; this CLI then ends without a reply, and the reason says so.
    ['verified-chat-unknown-event', [/shape Aitiarch expects/, /ended before it was complete/]],
    ['verified-chat-reply-takeaway', [/shape Aitiarch expects/, /wrong fields/]],
  ];
  // 2b. A CLI that adds an event kind Aitiarch has never seen, then answers: the reply arrives and no error is shown.
  await inApp('verified-chat-unknown-then-reply', async ({ panel }) => {
    await panel.locator('.chat-ai:not(.chat-streaming) .chat-add').waitFor();
    assert.match((await panel.locator('.chat-ai').last().innerText()).replace(/\s+/g, ' '), /Synthetic reply after a new event kind\./, 'the reply after an unknown event is shown');
    assert.equal(await panel.locator('.chat-error').count(), 0, 'and no error is shown');
  });
  for (const [scenario, patterns] of failing) {
    await inApp(scenario, async ({ page, panel }) => {
      const error = panel.locator('.chat-error'); await error.waitFor();
      const text = (await error.innerText()).replace(/\s+/g, ' ');
      assert.notEqual(text.replace(/\s*Dismiss\s*$/, '').trim(), GENERIC, `${scenario}: not the generic sentence`);
      for (const p of patterns) assert.match(text, p, `${scenario}: says why (${p})`);
      assert(text.includes('No retry was made.'), `${scenario}: keeps "No retry was made."`);
      assert(!/someone|supersecretvalue|private\\x/.test(text), `${scenario}: no paths or key-like values`);
      assert(!text.includes('volunteer picnic'), `${scenario}: no prompt text`);
      assert.equal(await error.getByRole('button', { name: 'Dismiss' }).count(), 1, `${scenario}: Dismiss is still there`);
      await page.screenshot({ path: path.join(out, `chat-send-${scenario}.png`) });
      await error.getByRole('button', { name: 'Dismiss' }).click();
      assert.equal(await panel.locator('.chat-error').count(), 0, `${scenario}: Dismiss clears it`);
    });
  }
  assert.deepEqual(external, [], 'no request left this machine');
  console.log(JSON.stringify({ passed: true, scenarios: ['verified-chat-real-stream', 'verified-chat-thinking-extras', 'verified-chat-reply-prose', 'verified-chat-reply-wrapped', 'verified-chat-reply-fenced', 'verified-chat-unknown-then-reply', ...failing.map(f => f[0])] }, null, 1));
} finally { await browser.close(); }
