import { loadSelectedConnectUsage } from '../vendor/connect-usage/core/client/loadSelectedConnectUsage';
/** Map the official shared client paths to the existing same-origin gateway.
 * No configurable origin, commercial claims, local storage or fallback data. */
export async function readMeuConnectUsage(input:{organizationId:string;getIdToken:()=>Promise<string>;fetchFn?:typeof fetch},signal:AbortSignal,now:()=>number=Date.now){
 const fetchFn=input.fetchFn??fetch;
 const gateway:typeof fetch=(path,init)=>{
   if(path!=='/api/core/usage'&&path!=='/api/core/usage-scope')throw Error('USAGE_PATH_INVALID');
   const headers=new Headers(init?.headers),token=headers.get('Authorization');
   if(!token)throw Error('USAGE_READ_AUTH_REQUIRED');
   headers.set('X-Connect-User-Authorization',token);
   const operation=path==='/api/core/usage-scope'?'connect-usage-scope':'connect-usage';
   return fetchFn('/api/system-gateway?operation='+operation,{...init,headers});
 };
 return loadSelectedConnectUsage({selection:{appId:'nestfinance',holder:{kind:'organization',ref:input.organizationId}},getIdToken:input.getIdToken,fetchFn:gateway},signal,now);
}
