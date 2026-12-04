import {modelArguments} from '../../shared/model-settings.ts';
import type {ModelEffort} from '../../shared/setup.ts';
/** Newer CLIs ship built-in plugins that load even in safe mode, some only for a signed-in account; a session reporting any plugin is
 *  stopped, so every built-in name found in CLI 2.1.336 is switched off. A name a CLI does not know has no effect. */
export const CLAUDE_BUILTIN_PLUGINS=['agents-md','claude-test','diff','easel','example-prompts','hipaa-default','keep-awake','mermaid','mods-guide','plugin-authoring',
  'privacy','promos','responsive-mode','sec-default','telemetry','terminal-progress','tips','title-mark','verbs','you-should-know'].map(name=>'cc-plugin-'+name+'@builtin');
export const CLAUDE_SETTINGS=JSON.stringify({disableAllHooks:true,enabledPlugins:Object.fromEntries(CLAUDE_BUILTIN_PLUGINS.map(name=>[name,false]))});
export interface ClaudeSelection {selection?:Readonly<ModelEffort>;effortSupported?:boolean}
export function claudeArguments(options: { stream?: boolean; hardening?: readonly string[]; partial?:boolean } & ClaudeSelection = {}): string[] {
  return ['-p', '--safe-mode', '--no-session-persistence', ...(options.hardening ?? []),
    '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--setting-sources', '', '--settings', CLAUDE_SETTINGS, '--disable-slash-commands',
    '--output-format', options.stream ? 'stream-json' : 'json',
    ...(options.stream ? ['--verbose', '--include-hook-events'] : []),...(options.partial?['--include-partial-messages']:[]),...modelArguments('claude',options.selection,options.effortSupported)];
}
/** A chat harness session: no settings, MCP, hooks or slash commands; the conversation is kept by the CLI under the app-chosen id (--session-id on the first turn, --resume after).
 *  The app's instruction and the pasted notes come from a file, never argv. Without `diagrams` it has no tools. With it (a note that shows diagrams) it has exactly one: Read, allowed only under the
 *  working folder (which holds nothing but PNG copies of the note's diagrams), everything else denied without asking. Verified on CLI 2.1.205 (shared/diagram-fence.ts). */
export const chatSessionArguments=(p:{id:string;resume:boolean;addendumFile:string;model?:string;diagrams?:boolean}&ClaudeSelection)=>['-p','--safe-mode',
  ...(p.diagrams?['--tools','Read','--allowedTools','Read(./**)','--permission-mode','dontAsk']:['--tools','']),
  '--strict-mcp-config','--mcp-config','{"mcpServers":{}}','--setting-sources','','--settings',CLAUDE_SETTINGS,'--disable-slash-commands','--output-format','stream-json','--verbose','--include-hook-events','--include-partial-messages',
  ...modelArguments('claude',p.selection??{model:p.model??null,effort:null},p.effortSupported),p.resume?'--resume':'--session-id',p.id,'--append-system-prompt-file',p.addendumFile];/** An investigation harness session: Read, Grep and Glob only (reads scoped to the working folder, which is the app's snapshot), everything else
 *  denied without asking, no settings, MCP, hooks or slash commands. Same session flags and instruction file as chat. */
export const investigateSessionArguments=(p:{id:string;resume:boolean;addendumFile:string;model?:string}&ClaudeSelection)=>['-p','--safe-mode','--tools','Read,Grep,Glob',
  '--allowedTools','Read(./**)','--disallowedTools','Bash,Write,Edit,MultiEdit,NotebookEdit,WebFetch,WebSearch,Task','--permission-mode','dontAsk',
  '--strict-mcp-config','--mcp-config','{"mcpServers":{}}','--setting-sources','','--settings',CLAUDE_SETTINGS,'--disable-slash-commands',
  '--output-format','stream-json','--verbose','--include-hook-events','--include-partial-messages',
  ...modelArguments('claude',p.selection??{model:p.model??null,effort:null},p.effortSupported),p.resume?'--resume':'--session-id',p.id,'--append-system-prompt-file',p.addendumFile];
