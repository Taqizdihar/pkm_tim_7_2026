import {useEffect,useRef,useState} from 'react';
import {getCareOccurrences} from '../../../api/memberApi.ts';
import type {CareOccurrence} from '../../../api/careConditionTypes.ts';

type Payload=Awaited<ReturnType<typeof getCareOccurrences>>;
type Entry={key:string;version:CareOccurrence[];data?:Payload;error?:string};
const cacheCapacity=8;

export function useAgendaRange(from:string,to:string,cultivationId:string,version:CareOccurrence[],enabled=true) {
  const key=[from,to,cultivationId].join(':');
  const cache=useRef(new Map<string,Entry>());
  const [entry,setEntry]=useState<Entry>();
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!enabled)return;
    const saved=cache.current.get(key);
    if(saved?.version===version){setEntry(saved);return;}
    let active=true;
    const update=(result:Entry)=>{
      if(!active)return;
      if(result.data){
        if(cache.current.size>=cacheCapacity)cache.current.delete(cache.current.keys().next().value!);
        cache.current.set(key,result);
      }
      setEntry(result);
    };
    getCareOccurrences({from,to,cultivationId}).then(
      data=>update({key,version,data}),
      error=>update({key,version,error:(error as Error).message}),
    );
    return ()=>{active=false;};
  },[key,version,enabled,attempt,from,to,cultivationId]);
  const matching=entry?.key===key&&entry.version===version?entry:undefined;
  const stored=cache.current.get(key);
  const data=matching?.data??(stored?.version===version?stored.data:undefined);
  return {data,error:matching?.error,pending:enabled&&!matching&&!data,retry:()=>{
    cache.current.delete(key);
    setEntry(undefined);
    retry(value=>value+1);
  }};
}
