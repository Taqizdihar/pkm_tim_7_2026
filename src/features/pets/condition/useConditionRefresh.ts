import {useEffect,useState} from 'react';

export function useConditionRefresh(
  ready:boolean,evaluatedAt:string|undefined,nextEvaluationAt:string|undefined,refresh:()=>Promise<void>,busy:boolean,
) {
  const [stale,setStale]=useState(false);
  useEffect(()=>{
    if(!ready||busy)return;
    let disposed=false,running=false,timeout:ReturnType<typeof setTimeout>|undefined;
    let lastAttempt=-Infinity;
    const schedule=(delay:number)=>{clearTimeout(timeout);timeout=setTimeout(()=>void update(),delay);};
    async function update(){
      if(disposed||running||document.visibilityState==='hidden')return;
      if(performance.now()-lastAttempt<3000){schedule(3000);return;}
      lastAttempt=performance.now();running=true;
      try{
        await refresh();
        if(!disposed){setStale(false);schedule(15*60_000);}
      }catch{
        if(!disposed){setStale(true);schedule(60_000);}
      }finally{running=false;}
    }
    const delay=nextEvaluationAt&&evaluatedAt?Date.parse(nextEvaluationAt)-Date.parse(evaluatedAt):15*60_000;
    schedule(Math.max(1000,Math.min(15*60_000,Number.isFinite(delay)?delay+250:15*60_000)));
    document.addEventListener('visibilitychange',update);
    window.addEventListener('focus',update);
    return ()=>{disposed=true;clearTimeout(timeout);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update);};
  },[ready,evaluatedAt,nextEvaluationAt,refresh,busy]);
  useEffect(()=>{if(evaluatedAt)setStale(false);},[evaluatedAt]);
  return stale;
}
