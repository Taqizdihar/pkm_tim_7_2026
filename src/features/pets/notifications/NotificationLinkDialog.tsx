import {useEffect,useState} from 'react';
import {getNotification,MemberApiError} from '../../../api/memberApi.ts';
import type {MemberNotification} from '../../../api/notificationTypes.ts';
import {PetDialogFrame} from '../PetDialogs.tsx';

type ReadState = {state:'loading'|'unavailable'|'failed'} | {state:'ready';item:MemberNotification};

export function NotificationLinkDialog({id,onClose,onOpen}:{id:string;onClose:()=>void;onOpen:(item:MemberNotification)=>Promise<void>}) {
  const [read,setRead]=useState<ReadState>({state:'loading'});
  const [retry,setRetry]=useState(0);
  const [opening,setOpening]=useState(false);
  const [problem,setProblem]=useState('');

  useEffect(()=>{
    let active=true;
    setRead({state:'loading'});
    getNotification(id).then(item=>{
      if(active)setRead({state:'ready',item});
    },error=>{
      if(active)setRead({state:error instanceof MemberApiError&&error.status===404?'unavailable':'failed'});
    });
    return ()=>{active=false;};
  },[id,retry]);

  const show=async(item:MemberNotification)=>{
    setProblem('');
    setOpening(true);
    try{await onOpen(item);onClose();}
    catch{setProblem('Kegiatan tidak tersedia saat ini. Buka Jadwal untuk melihat kegiatan terbaru.');setOpening(false);}
  };

  const item=read.state==='ready'?read.item:undefined;
  const title=item?.actionable?item.title:'Pengingat Dewi Sri';
  return <PetDialogFrame title={title} onClose={onClose} busy={opening}>
    {read.state==='loading'&&<p role="status">Memeriksa pengingat…</p>}
    {read.state==='unavailable'&&<p>Pengingat ini sudah tidak tersedia.</p>}
    {read.state==='failed'&&<>
      <p role="alert">Pengingat belum dapat diperiksa. Pastikan sambungan tersedia.</p>
      <button className="app-button app-button--secondary" type="button" onClick={()=>setRetry(value=>value+1)}>Coba lagi</button>
    </>}
    {item&&(item.actionable?<>
      <p>{item.body}</p>
      {problem&&<p role="alert">{problem}</p>}
      <button className="app-button" type="button" disabled={opening} onClick={()=>void show(item)}>Lihat jadwal</button>
    </>:<p>{item.resolutionReason==='completed'?'Kegiatan ini sudah tercatat.':'Pengingat ini sudah tidak aktif.'}</p>)}
  </PetDialogFrame>;
}
