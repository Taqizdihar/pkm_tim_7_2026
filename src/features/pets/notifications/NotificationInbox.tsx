import {useEffect,useRef,useState} from 'react';
import {Bell,Check,Clock3,TriangleAlert} from 'lucide-react';
import {getNotifications,updateNotification} from '../../../api/memberApi.ts';
import type {MemberNotification,NotificationFilter,NotificationPage,NotificationSummary} from '../../../api/notificationTypes.ts';
import {localDay} from '../../care-planning/rules.tsx';
import {PetDialogFrame} from '../PetDialogs.tsx';

const filters=[['all','Semua'],['unread','Belum dibaca'],['active','Masih aktif']] as const;
const resolutionLabels={
  completed:'Kegiatan selesai',superseded:'Digantikan pengingat baru',cancelled:'Kegiatan dibatalkan',
  no_longer_actionable:'Pengingat berakhir',concern_resolved:'Laporan sudah ditangani',
};

export function NotificationInbox({timezone,summary,revision,onSummary,onOpen,onPet,onSettings,onClose}:{
  timezone:string;summary?:NotificationSummary;revision?:string;onSummary:(value:NotificationSummary)=>void;
  onOpen:(item:MemberNotification)=>Promise<void>;onPet:(id:string)=>void;onSettings:()=>void;onClose:()=>void;
}){
  const [filter,setFilter]=useState<NotificationFilter>('all'),[page,setPage]=useState<NotificationPage>();
  const [version,reload]=useState(0),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const generation=useRef(0);
  const updateSummary=useRef(onSummary);
  updateSummary.current=onSummary;
  const availability=page?.status??summary?.status;
  useEffect(()=>{
    const request=++generation.current;
    setLoading(true);setError('');
    getNotifications(filter).then(result=>{
      if(request!==generation.current)return;
      setPage(result);updateSummary.current(result);
    },failure=>{if(request===generation.current)setError((failure as Error).message);})
      .finally(()=>{if(request===generation.current)setLoading(false);});
    return ()=>{generation.current++;};
  },[filter,revision,version]);
  const changeFilter=(next:NotificationFilter)=>{
    if(next===filter)return;
    generation.current++;setPage(undefined);setFilter(next);setLoading(true);
  };
  const more=async()=>{
    if(!page?.nextCursor)return;
    const request=generation.current;
    setBusy(true);setError('');
    try{
      const result=await getNotifications(filter,page.nextCursor);
      if(request!==generation.current)return;
      const previous=new Set(page.items.map(item=>item.id));
      setPage({...result,items:[...page.items,...result.items.filter(item=>!previous.has(item.id))]});
      updateSummary.current(result);
    }catch(failure){if(request===generation.current)setError((failure as Error).message);}
    finally{setBusy(false);}
  };
  const action=async(kind:'read'|'dismiss'|'read-all',item?:MemberNotification,open=false)=>{
    setBusy(true);setError('');
    try{
      if(!open||!item?.readAt)updateSummary.current(await updateNotification(kind,item?.id));
      if(open&&item)await onOpen(item);
      else reload(value=>value+1);
    }catch(failure){setError((failure as Error).message);}
    finally{setBusy(false);}
  };
  const groups=new Map<string,MemberNotification[]>();
  for(const item of page?.items??[]){
    const day=localDay(new Date(item.triggeredAt),timezone);
    const list=groups.get(day)??[];
    list.push(item);groups.set(day,list);
  }
  const days=[...groups.keys()].sort().reverse();
  const today=localDay(new Date(revision??Date.now()),timezone);
  const dayLabel=new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'UTC'});
  const timeLabel=new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:timezone});
  const active=availability==='ready',enabled=page?.remindersEnabled??summary?.remindersEnabled;
  return <PetDialogFrame title="Notifikasi" onClose={onClose} busy={busy}>
    <div className="notification-inbox" data-tour="notifications.inbox">
      {(active||(!availability&&loading))&&<div className="notification-controls">
        <label data-tour="notifications.filter">Tampilkan<select value={filter} onChange={event=>changeFilter(event.target.value as NotificationFilter)} disabled={busy}>
          {filters.map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        <button type="button" className="text-button" data-tour="notifications.mark-all-read" disabled={busy||loading}
          onClick={()=>void action('read-all')}>Tandai semua dibaca</button>
      </div>}
      {active&&enabled===false&&<div className="notification-note">
        <p>Pengingat sedang dinonaktifkan. Jadwal dan kondisi Pet tetap tersedia.</p>
        <button className="text-button" type="button" onClick={onSettings}>Buka pengaturan pengingat</button>
      </div>}
      {loading&&<p className="notification-note" role="status">Memuat notifikasi…</p>}
      {error&&<div className="notification-error">
        <p role="alert"><TriangleAlert size={18} aria-hidden="true"/>{error}</p>
        <button type="button" className="text-button" onClick={event=>{
          event.currentTarget.closest('dialog')?.querySelector('h2')?.focus({preventScroll:true});
          reload(value=>value+1);
        }}>Coba lagi</button>
      </div>}
      {!loading&&!error&&!active&&<div className="notification-note"><Bell size={23} aria-hidden="true"/><h3>Notifikasi sedang disiapkan</h3>
        <p>Anda dapat membuka Jadwal untuk melihat kegiatan perawatan.</p></div>}
      {!loading&&!error&&active&&!days.length&&<div className="notification-note"><Bell size={23} aria-hidden="true"/>
        <h3>{filter==='unread'?'Semua notifikasi sudah dibaca':filter==='active'?'Tidak ada pengingat aktif':'Belum ada notifikasi'}</h3>
        {filter==='all'&&enabled&&<p>Pengingat perawatan akan muncul di sini saat diperlukan.</p>}</div>}
      {active&&days.map(day=><section className="notification-day" key={day}>
        <h3>{day===today?'Hari ini':dayLabel.format(new Date(day+'T00:00:00Z'))}</h3>
        {groups.get(day)?.map(item=>{
          const Icon=item.resolvedAt?Check:item.kind==='care_concern'?TriangleAlert:Clock3;
          return <article className={`notification-item ${item.readAt?'':'is-unread'}`} key={item.id} data-tour="notifications.item" data-notification-id={item.id}>
            <span className="notification-icon"><Icon size={20} aria-hidden="true"/></span>
            <div className="notification-copy">
              <h4>{item.title}</h4>
              <p>{item.body}</p>
              <p className="notification-meta">{item.petName} · <time dateTime={item.triggeredAt}>{timeLabel.format(new Date(item.triggeredAt))}</time>
                {!item.readAt&&<span data-tour="notifications.unread"> · Belum dibaca</span>}</p>
              {item.resolutionReason&&<p className="notification-meta">{resolutionLabels[item.resolutionReason]}</p>}
            </div>
            <div className="notification-actions">
              <button type="button" className="app-button app-button--secondary" data-tour="notifications.open-activity" disabled={busy}
                onClick={()=>void action('read',item,true)}>Lihat kegiatan</button>
              {item.kind==='care_concern'&&<button type="button" className="text-button" disabled={busy} onClick={()=>onPet(item.cultivationId)}>Lihat kondisi Pet</button>}
              {!item.readAt&&<button type="button" className="text-button" disabled={busy} onClick={()=>void action('read',item)}>Tandai sudah dibaca</button>}
              <button type="button" className="text-button" disabled={busy} onClick={()=>void action('dismiss',item)}>Tutup pengingat</button>
            </div>
          </article>;
        })}
      </section>)}
      {page?.nextCursor&&<button className="app-button app-button--secondary" type="button" onClick={()=>void more()} disabled={busy||loading}>Muat lebih lama</button>}
    </div>
  </PetDialogFrame>;
}
