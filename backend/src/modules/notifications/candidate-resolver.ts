import type {MemberConditionData} from '../care-condition/reader.js';
import type {NotificationCandidate,NotificationKind} from './types.js';

const bounded = (value:string,max:number)=>Array.from(value).slice(0,max).join('');

export function notificationCandidates(data:MemberConditionData):NotificationCandidate[]{
  const items=new Map(data.careOccurrences.map(item=>[item.id,item]));
  const candidates:NotificationCandidate[]=[];
  for(const condition of Object.values(data.careConditions)){
    for(const reason of condition.reasons){
      const item=items.get(reason.occurrenceId);
      if(!item?.isActionable)continue;
      const concern=reason.kind==='concern'&&item.canResolveConcern&&item.outcome==='checked-concern';
      if(!concern&&(item.state!=='open'||item.status!==reason.kind))continue;
      const kind:NotificationKind=concern?'care_concern':item.status==='due'?'care_due':'care_overdue';
      const triggeredAt=concern?item.recordedAt:item.status==='due'?item.dueAt:
        new Date(Date.parse(item.graceDeadlineAt)+1).toISOString();
      if(!triggeredAt)continue;
      const title=concern?'Ada hal yang perlu diperhatikan':item.status==='due'?`Waktunya merawat ${item.nickname}`:'Perawatan belum tercatat';
      const body=concern?`Tinjau laporan pemeriksaan “${item.label}” untuk ${item.nickname}.`:
        `“${item.label}” untuk ${item.nickname} belum tercatat.`;
      candidates.push({occurrenceId:item.id,kind,priority:item.priority,title:bounded(title,160),body:bounded(body,500),triggeredAt});
    }
  }
  return candidates;
}
