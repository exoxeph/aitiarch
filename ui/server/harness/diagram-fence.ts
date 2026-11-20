// A conversation turn that may open diagram pictures is stopped by the app. One error says which fence it was, in words that are safe to show
// (the words come from shared/diagram-fence.ts: never a path, a file name from the stream or any text of the reply).
import {FENCE_WORDS,type FenceCode} from '../../shared/diagram-fence.ts';
import {ProviderError} from '../providers/index.ts';

export class FenceStop extends ProviderError {
 readonly fence:FenceCode;
 /** What the CLI had spent when the turn was stopped, when it said (the cost cap). */
 constructor(fence:FenceCode){
  super('invalid_response');this.name='FenceStop';this.fence=fence;
  this.reason={kind:'unparseable',detail:FENCE_WORDS[fence]};
 }
}
