import type { VercelRequest,VercelResponse } from '@vercel/node';
import type { Request,Response } from 'express';
import { createConnectUsageProxy } from '../../../src/vendor/connect-usage/core/runtime/connectUsageProxy.js';

/** A thin host adapter to the pinned shared Connect proxy. Only the Hub
 * authorizes commercial access. The finance entity is not a wallet selector. */
export function createNestFinanceUsageHandler(mode:'scope'|'snapshot'|'history',fetchImpl:typeof fetch=fetch,enabled=()=>process.env.NESTFINANCE_CONNECT_USAGE_READ_ENABLED==='true'&&(mode!=='history'||process.env.NESTFINANCE_CONNECT_USAGE_HISTORY_READ_ENABLED==='true')){
 const proxy=createConnectUsageProxy({hubOrigin:'https://www.millionsnest.com',fetchImpl,allowOrganization:true,allowNestBalance:false,mode});
 return async(req:VercelRequest,res:VercelResponse)=>{
  res.setHeader('Cache-Control','no-store, private');
  if(req.method!=='POST')return res.status(405).json({success:false,code:'METHOD_NOT_ALLOWED'});
  if(!enabled())return res.status(404).json({success:false,code:'USAGE_NOT_ENABLED'});
  const token=req.headers['x-connect-user-authorization']??req.headers.authorization;
  if(typeof token!=='string'||token.length>16384||!/^Bearer [^\s]+$/i.test(token))return res.status(401).json({success:false,code:'AUTH_REQUIRED'});
  const page=req.body;
  const body=mode==='history'?page?.selection:page;
  if(mode==='history'&&(!page||typeof page!=='object'||Array.isArray(page)||Object.keys(page).length!==3||!Object.hasOwn(page,'selection')||!Object.hasOwn(page,'cursor')||!Object.hasOwn(page,'limit')))return res.status(400).json({success:false,code:'INVALID_USAGE_HISTORY_PAGE'});
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||body.appId!=='nestfinance'||
     !body.holder||typeof body.holder!=='object'||Array.isArray(body.holder)||Object.keys(body.holder).length!==2||
     body.holder.kind!=='organization'||typeof body.holder.ref!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(body.holder.ref))
     return res.status(400).json({success:false,code:'INVALID_USAGE_SELECTION'});
  return proxy({headers:{authorization:token},body:mode==='history'?{selection:{appId:'nestfinance',holder:{kind:'organization',ref:body.holder.ref}},cursor:page.cursor,limit:page.limit}:{appId:'nestfinance',holder:{kind:'organization',ref:body.holder.ref}}} as unknown as Request,res as unknown as Response);
 };
}
export const connectUsageScope=createNestFinanceUsageHandler('scope');
export const connectUsageSnapshot=createNestFinanceUsageHandler('snapshot');

export const connectUsageHistory=createNestFinanceUsageHandler('history');
