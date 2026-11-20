import {describe,expect,it} from 'vitest';
import {cliNotice} from '../src/settings/settings-model.ts';

// Settings logic without a browser.
describe('the CLI version notice',()=>{
 it('is shown only when the CLI is not the version the diagram fence was verified on, and says which version that was',()=>{
  expect(cliNotice({version:'2.1.205',tested:'2.1.205'})).toBeNull();
  expect(cliNotice({version:'2.2.0',tested:'2.1.205'})).toBe('Your Claude Code CLI is version 2.2.0: the diagram fence was verified on 2.1.205. A conversation that may open diagrams is still watched by Aitiarch, which stops any read outside its diagram folder.');
  expect(cliNotice({version:null,tested:'2.1.205'})).toMatch(/^The version of your Claude Code CLI could not be read: the diagram fence was verified on 2\.1\.205\./);
 });
});
