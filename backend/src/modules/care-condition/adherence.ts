import type {CareAdherence, CareOccurrenceSnapshot} from './condition-types.js';
import {ADHERENCE_WINDOW_DAYS, DAY_MS, PRIORITY_WEIGHT} from './policy.js';

const metricBySlot: Record<string,'stat1'|'stat2'|'stat3'> = {
  action1:'stat1', action2:'stat2', action3:'stat3',
};

interface WeightedTotal {weight:number;score:number}
const scorePercentage = (total: WeightedTotal) => total.weight ? Math.round(100*total.score/total.weight) : null;

export function careAdherence(occurrences: readonly CareOccurrenceSnapshot[], trackingStartedAt: string, now: Date): CareAdherence {
  const end=now.getTime(),start=Math.max(Date.parse(trackingStartedAt),end-ADHERENCE_WINDOW_DAYS*DAY_MS);
  const totals={stat1:{weight:0,score:0},stat2:{weight:0,score:0},stat3:{weight:0,score:0},overall:{weight:0,score:0}};
  let sampleSize=0;
  for(const occurrence of occurrences) {
    const due=Date.parse(occurrence.dueAt), deadline=Date.parse(occurrence.graceDeadlineAt);
    if(due<start||occurrence.state==='cancelled')continue;
    let score=0;
    if(occurrence.state==='completed') {
      if(!occurrence.performedAt||Date.parse(occurrence.performedAt)>end)continue;
      score=Date.parse(occurrence.performedAt)<=deadline?1:0.5;
    } else if(end<=deadline)continue;
    const weight=PRIORITY_WEIGHT[occurrence.priority],slot=metricBySlot[occurrence.slot??''];
    totals.overall.weight+=weight;
    totals.overall.score+=weight*score;
    if(slot){
      totals[slot].weight+=weight;
      totals[slot].score+=weight*score;
    }
    sampleSize++;
  }
  return {stat1:scorePercentage(totals.stat1),stat2:scorePercentage(totals.stat2),stat3:scorePercentage(totals.stat3),
    overall:scorePercentage(totals.overall),sampleSize,windowDays:ADHERENCE_WINDOW_DAYS};
}
