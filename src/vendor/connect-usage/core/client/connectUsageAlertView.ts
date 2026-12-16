import type {UsageView,UsageMeter} from './connectUsageViewModel';
import {projectUsageAlert,type UsageAlertLevel} from '../runtime/universalUsageAlertShadow';
export type MeterAlert={id:UsageMeter;level:UsageAlertLevel;state:'threshold'|'exhausted'|'unavailable_units'};
/** Informational UI only. No forecast without complete daily history, no
 * notification, entitlement, quota grant or dispatch decision. */
export function projectUsageIndicators(view:UsageView):MeterAlert[]{
 if(view.kind!=='ready')return [];
 const alerts:MeterAlert[]=[];
 for(const meter of view.meters){
  if(meter.granted===0)continue;
  const result=projectUsageAlert({total:meter.granted,consumed:meter.consumed,available:meter.available,dailyUsage:[],minCompleteDays:7,forecastDays:3});
  if(result.kind!=='shadow_alert')continue;
  if(result.exhausted)alerts.push({id:meter.id,level:100,state:'exhausted'});
  else if(result.noAvailableUnits)alerts.push({id:meter.id,level:result.level,state:'unavailable_units'});
  else if(result.level>=50)alerts.push({id:meter.id,level:result.level,state:'threshold'});
 }
 return alerts;
}
