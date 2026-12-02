import {useCallback,useEffect,useRef,useState} from 'react';
import {acceptsExpression,ambientExpressionDelay,expressionRegistry,reasonEmoji,resolvePetExpression} from './expressionRegistry.ts';
import type {PetExpressionContext,PetExpressionId,PetInteraction} from './expressionRegistry.ts';
import type {CareOutcome} from '../../../api/careConditionTypes.ts';

interface Bubble {id:PetExpressionId;emoji?:string}
export function usePetExpressions(context:PetExpressionContext,active:boolean,feedbackId?:string,feedbackOutcome?:CareOutcome) {
  const [bubble,setBubble]=useState<Bubble>();
  const current=useRef<PetExpressionId|undefined>(undefined);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const schedule=useRef<()=>void>(()=>{});
  const enabled=useRef(false);
  const latest=useRef(context);
  const shownFeedback=useRef<string|undefined>(undefined);
  const reasonIndex=useRef(0);
  latest.current=context;

  const clear=useCallback(()=>{
    clearTimeout(timer.current);
    current.current=undefined;
    setBubble(undefined);
  },[]);
  const show=useCallback((id:PetExpressionId,emoji?:string)=>{
    if(!enabled.current||!acceptsExpression(current.current,id))return false;
    clearTimeout(timer.current);
    current.current=id;
    setBubble({id,emoji});
    timer.current=setTimeout(()=>{clear();schedule.current();},expressionRegistry[id].durationMs);
    return true;
  },[clear]);

  useEffect(()=>{
    enabled.current=active;
    clear();
    schedule.current=()=>{
      if(!enabled.current)return;
      timer.current=setTimeout(()=>{
        const frame=latest.current;
        const reasons=frame.reasons?.slice(0,4)??[];
        const reason=reasons[reasonIndex.current%reasons.length];
        if(reason){reasonIndex.current++;show('condition-reason',reasonEmoji(reason,frame.category));}
        else show(resolvePetExpression(frame));
      },ambientExpressionDelay());
    };
    schedule.current();
    return ()=>{enabled.current=false;clearTimeout(timer.current);};
  },[active,context.category,context.speciesSlug,clear,show]);

  const reasonSignature=context.reasons?.map(r=>`${r.occurrenceId}:${r.kind}:${r.code}`).join('|');
  useEffect(()=>{
    reasonIndex.current=0;
    if(current.current&&expressionRegistry[current.current].priority>=expressionRegistry.petting.priority)return;
    clear();
    schedule.current();
  },[context.visualState,context.authoritativeStatus,reasonSignature,clear]);

  useEffect(()=>{
    if(active&&feedbackId&&shownFeedback.current!==feedbackId){
      const id=feedbackOutcome==='checked-ok'?'inspection-success':feedbackOutcome==='checked-concern'?'inspection-concern':'care-success';
      if(show(id))shownFeedback.current=feedbackId;
    }
  },[active,feedbackId,feedbackOutcome,show]);

  const interact=useCallback((interaction:PetInteraction)=>show(interaction),[show]);
  return {expression:bubble?.id,emoji:bubble?.emoji,interact};
}
