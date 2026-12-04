// A newer Claude CLI may reword its help. The install check asks whether each pinned flag is declared, as it does for Codex;
// the running session is still stopped if it reports any tool, MCP server or plugin. Synthetic help text, no executable.
import {describe,expect,it} from 'vitest';
import {assessCapabilities} from '../server/providers/capabilities.ts';
import {claudeHelp} from './fixtures/cli-help.ts';

const config={provider:'claude',contract:'claude-canary-2.1.205'} as const;
const reworded=claudeHelp
 .replace('--tools Use "" to disable all tools','--tools <tools...>  Built-in tools to make available: "" for none')
 .replace('--no-session-persistence Disable session persistence',"--no-session-persistence  Don't save sessions to disk")
 .replace('--settings Settings JSON file or a JSON string','--settings <file-or-json>  Settings file or JSON string to load');

describe('Claude help wording',()=>{
 it('accepts a newer version whose help reworded the pinned flags',()=>{
  const result=assessCapabilities(config,'2.1.336 (Claude Code)',reworded);
  expect(result).toMatchObject({available:true,version:'2.1.336'});
 });
 it.each(['--tools','--no-session-persistence','--settings','--safe-mode','--strict-mcp-config','--setting-sources','--disable-slash-commands','--include-hook-events'])(
  'still refuses a version that no longer declares %s',flag=>{
   const result=assessCapabilities(config,'2.1.336 (Claude Code)',reworded.replace('  '+flag,'  --gone'));
   expect(result.available).toBe(false);
   if(!result.available)expect(result.message).toContain(flag);
  });
 it('still refuses a version below the tested minimum',()=>{
  expect(assessCapabilities(config,'2.1.204 (Claude Code)',reworded).available).toBe(false);
 });
});
