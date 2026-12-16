import { projectUsageView, type UsageSnapshot, type UsageView } from './connectUsageViewModel';
export type UsageScope = UsageSnapshot['scope'];
export type UsageReadPort = (scope:UsageScope,signal:AbortSignal)=>Promise<unknown>;
export type UsageReadState = Readonly<{view:UsageView;loading:boolean;validUntilMs?:number}>;
const empty=():UsageReadState=>({view:{kind:'unavailable'},loading:false});
const scopeKey=(s:UsageScope)=>JSON.stringify([s.walletId,s.actorRef,s.appId]);
/** Host supplies an authorized scope independently of the snapshot, and a
 * session-bound authenticated transport. No URL, token storage, or fallback.
 * Request fencing prevents cross-scope and out-of-order results. */
export class ConnectUsageController {
  private state:UsageReadState=empty();
  private scope:UsageScope|null=null;
  private generation=0;
  private pending?:AbortController;
  private listeners=new Set<()=>void>();
  constructor(private readonly read:UsageReadPort,private readonly now:()=>number=Date.now){}
  subscribe=(fn:()=>void)=>{this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};};
  getState=()=>this.state;
  private publish(state:UsageReadState){this.state=state;for(const fn of this.listeners)fn();}
  setScope(scope:UsageScope|null){
    this.generation++;this.pending?.abort();this.pending=undefined;
    this.scope=scope?{...scope}:null;
    this.publish(empty());
  }
  expire(){
    if(this.state.validUntilMs!==undefined&&this.now()>=this.state.validUntilMs)this.publish(empty());
  }
  async refresh(){
    const scope=this.scope;
    if(!scope)return;
    const generation=++this.generation;this.pending?.abort();
    const pending=new AbortController();this.pending=pending;
    this.publish({view:{kind:'unavailable'},loading:true});
    try{
      const envelope=await this.read({...scope},pending.signal) as {success?:unknown;snapshot?:UsageSnapshot};
      if(generation!==this.generation||pending.signal.aborted||!this.scope||scopeKey(scope)!==scopeKey(this.scope))return;
      const snapshot=envelope?.success===true?envelope.snapshot:null;
      const view=projectUsageView(snapshot??null,scope,this.now());
      this.publish(view.kind==='ready'&&snapshot?{view,loading:false,validUntilMs:snapshot.validUntilMs}:empty());
    }catch{
      if(generation===this.generation&&!pending.signal.aborted)this.publish(empty());
    }finally{
      if(this.pending===pending)this.pending=undefined;
    }
  }
  dispose(){this.setScope(null);this.listeners.clear();}
}
