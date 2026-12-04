// When Kiro's service refuses an account, the failure code says so. Only the code is shown; the provider's text is not.
// Synthetic errors, no executable or account.
import {expect,it} from 'vitest';
import {kiroErrorCode} from '../server/providers/tool-less.ts';

it.each([
 [{code:-32603,message:'Internal error',data:'AccessDeniedException: Your User ID is temporarily suspended.'},'kiro_account_suspended'],
 [{code:-32603,message:'Internal error',data:{reason:'AccessDeniedException',message:'User is not authorized'}},'kiro_access_denied'],
 [{code:-32603,message:'Internal error'},'acp_error'],
 [undefined,'acp_error'],
])('names the refusal in %j',(error,code)=>{
 expect(kiroErrorCode(error)).toBe(code);
});
