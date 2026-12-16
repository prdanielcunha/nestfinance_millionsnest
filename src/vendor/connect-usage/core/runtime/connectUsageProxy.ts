import type { Request, Response } from 'express';
import {validateHistory,validHistoryCursor} from '../client/connectUsageHistory';
import { projectUsageView, type UsageSnapshot } from '../client/connectUsageViewModel';
export const CONNECT_USAGE_PROXY_PATH='/api/core/usage';
export const CONNECT_USAGE_HISTORY_PROXY_PATH='/api/core/usage-history';
export const CONNECT_USAGE_SCOPE_PROXY_PATH='/api/core/usage-scope';
const HUB_USAGE_PATH='/api/ecosystem/connect/usage';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const origins=new Set(['https://www.millionsnest.com','https://millionsnest.com']);
/** Read-only bridge, never commercial authority. Only forward the verified
 * route selector and Firebase bearer to the official Hub, which performs
 * actual token/revocation/app/grant/lot authorization in its own transaction.
 */
export function createConnectUsageProxy(options:{hubOrigin:string;fetchImpl?:typeof fetch;now?:()=>number;allowOrganization:boolean;allowNestBalance:boolean;mode?:'snapshot'|'scope'|'history'}){
 const origin=new URL(options.hubOrigin);
 if(!origins.has(origin.origin)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)
   throw Error('USAGE_HUB_ORIGIN_INVALID');
 const endpoint=new URL(options.mode==='scope'?HUB_USAGE_PATH+'-scope':options.mode==='history'?HUB_USAGE_PATH+'-history':HUB_USAGE_PATH,origin.origin).toString();
 const fetchImpl=options.fetchImpl??fetch;
 const now=options.now??Date.now;
 return async(req:Request,res:Response)=>{
   res.setHeader('Cache-Control','no-store, private');
   const error=(status:number,code:string)=>res.status(status).json({success:false,code});
   const authorization=req.headers.authorization;
   if(typeof authorization!=='string'||authorization.length>16384||!/^Bearer [^\s]+$/i.test(authorization))return error(401,'AUTH_REQUIRED');
   const page:unknown=req.body;
   if(options.mode==='history'&&(!record(page)||Object.keys(page).length!==3||!Object.hasOwn(page,'selection')||!validHistoryCursor(page.cursor)||typeof page.limit!=='number'||!Number.isInteger(page.limit)||page.limit<1||page.limit>20))return error(400,'INVALID_USAGE_HISTORY_PAGE');
   const body:unknown=options.mode==='history'&&record(page)?page.selection:page;
   if(!record(body)||Object.keys(body).length!==2||!id(body.appId)||!record(body.holder)||
      Object.keys(body.holder).length!==2||!id(body.holder.ref))
      return error(400,'INVALID_USAGE_SELECTION');
   const kind=body.holder.kind;
   const organization=options.allowOrganization&&kind==='organization'&&body.appId!=='nestbalance';
   const nestBalance=options.allowNestBalance&&body.appId==='nestbalance'&&(kind==='personal'||kind==='household');
   if(!organization&&!nestBalance)return error(400,'INVALID_USAGE_SELECTION');
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),8000);
   try{
     const upstream=await fetchImpl(endpoint,{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json',Accept:'application/json','Cache-Control':'no-store'},
       body:JSON.stringify(options.mode==='history'&&record(page)?{selection:{appId:body.appId,holder:{kind,ref:body.holder.ref}},cursor:page.cursor,limit:page.limit}:{appId:body.appId,holder:{kind,ref:body.holder.ref}}),cache:'no-store',redirect:'error',signal:controller.signal});
     if(upstream.status===401)return error(401,'AUTH_REQUIRED');
     if(upstream.status===403)return error(403,'USAGE_ACCESS_DENIED');
     if(upstream.status===404)return error(404,'USAGE_NOT_ENABLED');
     if(!upstream.ok)return error(503,'USAGE_UNAVAILABLE');
     const raw=await upstream.text();
     if(raw.length>65536)return error(503,'USAGE_UNAVAILABLE');
     const payload=JSON.parse(raw) as {success?:unknown;snapshot?:UsageSnapshot;selection?:unknown;scope?:unknown;validUntilMs?:unknown;history?:unknown};
     if(options.mode==='history'){
       const h=payload.history;
       if(payload.success!==true||!record(h)||!record(h.scope)||h.scope.appId!==body.appId||!id(h.scope.walletId)||!id(h.scope.actorRef)||!record(page))return error(503,'USAGE_UNAVAILABLE');
       const history=validateHistory(h,{walletId:h.scope.walletId,actorRef:h.scope.actorRef,appId:body.appId},now(),Number(page.limit));
       return res.status(200).json({success:true,history});
     }
     if(options.mode==='scope'){
       const selected=payload.selection,scope=payload.scope,deadline=payload.validUntilMs,current=now();
       if(payload.success!==true||!record(selected)||Object.keys(selected).length!==2||selected.appId!==body.appId||
          !record(selected.holder)||Object.keys(selected.holder).length!==2||selected.holder.kind!==kind||selected.holder.ref!==body.holder.ref||
          !record(scope)||Object.keys(scope).length!==3||scope.appId!==body.appId||!id(scope.walletId)||!id(scope.actorRef)||
          typeof deadline!=='number'||!Number.isSafeInteger(deadline)||deadline<=current||deadline>current+60000)
         return error(503,'USAGE_UNAVAILABLE');
       return res.status(200).json({success:true,selection:{appId:body.appId,holder:{kind,ref:body.holder.ref}},scope:{walletId:scope.walletId,actorRef:scope.actorRef,appId:scope.appId},validUntilMs:deadline});
     }
     const snapshot=payload.snapshot;
     if(payload.success!==true||!snapshot||snapshot.scope?.appId!==body.appId||
        projectUsageView(snapshot,snapshot.scope,now()).kind!=='ready')return error(503,'USAGE_UNAVAILABLE');
     // Return the Hub payload only. Client still must bind to independently
     // resolved scope and must not use this snapshot as dispatch permission.
     return res.status(200).json({success:true,snapshot});
   }catch{return error(503,'USAGE_UNAVAILABLE');}
   finally{clearTimeout(timer);}
 };
}
