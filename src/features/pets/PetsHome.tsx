import {useEffect,useState} from 'react';
import {Bell,Bird,BookOpen,Check,ChevronRight,CloudSun,Fish,History,NotebookPen,Plus,Sprout,Trophy,Users,Volume2,VolumeX} from 'lucide-react';
import type {ActiveScreen,PetType,UserProfile} from '../../types/index.ts';
import type {Cultivation,InstanceSchedule} from '../../api/memberTypes.ts';
import {primePetAudio} from '../../utils/audioEffects.ts';
import {Brand} from '../../components/ui/Brand.tsx';
import {HomeActionIcon} from '../../components/garden/HomeActionIcon.tsx';
import {PET_CATEGORIES,PetVisual,petDescription} from './PetVisual.tsx';
import {InstanceScheduleItems} from './PetSchedules.tsx';
import {PetDialogFrame} from './PetDialogs.tsx';
import {canAnimateOwnedPet} from './careAnimation.ts';
import {PetMotionToggle,type PetPlaybackSettings} from './PetPlayback.tsx';
import type {PetAnimationEvent} from './animation/types.ts';

const icons={tunas:Sprout,koki:Fish,kuning:Bird};
function HabitatPet({pet,playback,obscured,onDetail}: {
  pet:Cultivation;playback:PetPlaybackSettings;obscured:boolean;onDetail:()=>void;
}) {
  const [event,setEvent]=useState<PetAnimationEvent>();
  const [status,setStatus]=useState('loading');
  const animated=canAnimateOwnedPet(pet);
  useEffect(()=>{
    if(!event)return;
    const timer=setTimeout(()=>setEvent(undefined),2000);
    return ()=>clearTimeout(timer);
  },[event]);
  const petHen=()=>{
    if(event||obscured)return;
    if(!playback.paused)primePetAudio(playback.sound);
    setEvent({id:crypto.randomUUID(),clip:'petting',priority:1});
  };
  return <>
    <button type="button" className="gh-subject" aria-label={`Lihat detail ${pet.nickname}`} onClick={onDetail}>
      <PetVisual pet={pet} animated={animated} paused={obscured||playback.paused}
        sound={playback.sound} event={playback.paused?undefined:event} onStatus={setStatus}/>
    </button>
    {animated && <div className="pet-motion-controls">
      {status==='ready'&&<button type="button" className="text-button" aria-label={`Elus ${pet.nickname}`}
        aria-disabled={!!event} onClick={petHen}>Elus</button>}
      {status==='ready' && <PetMotionToggle playback={playback}/>}
      <span className="pet-petting-status" role="status">{event?'Dielus':''}</span>
    </div>}
  </>;
}

export function PetsHome({pet,pets,type,ready,profile,now,schedules,totalCareCount,totalPoints,streakDays,dailyClaimed,playback,obscured,onSelectCategory,onPick,onAdd,onDetail,onCare,onBulk,onPhoto,onComplete,onNavigate,onSound,onReward}:{
  pet?:Cultivation;pets:Cultivation[];type:PetType;ready:boolean;profile:UserProfile;now:{date:string;time:string};schedules:InstanceSchedule[];
  totalCareCount:number;totalPoints:number;streakDays:number;dailyClaimed:boolean;onSelectCategory:(type:PetType)=>void;onPick:()=>void;onAdd:()=>void;onDetail:()=>void;onCare:()=>void;onBulk:()=>void;onPhoto:()=>void;
  playback:PetPlaybackSettings;obscured:boolean;
  onComplete:(entry:InstanceSchedule)=>Promise<unknown>;onNavigate:(screen:ActiveScreen)=>void;onSound:()=>void;onReward:()=>void;
}){
  const [weather,setWeather]=useState(false),entries=schedules.filter(s=>s.enabled),pending=entries.filter(s=>s.doneOn!==now.date),due=profile.reminderEnabled?pending.filter(s=>s.time<=now.time):[];
  const hour=Number(now.time.slice(0,2)),greeting=hour<11?'Selamat pagi':hour<15?'Selamat siang':hour<18?'Selamat sore':'Selamat malam';
  const count=pets.filter(p=>p.status==='active').length;
  return <main className="garden-home-v2 app-content pet-home">
    <header className="gh-masthead">
      <div className="gh-header"><Brand/><div className="gh-header-actions"><button type="button" className="icon-button gh-sound" aria-label={profile.soundEnabled?'Matikan suara':'Aktifkan suara'} aria-pressed={profile.soundEnabled} onClick={onSound}>{profile.soundEnabled?<Volume2 size={19}/>:<VolumeX size={19}/>}</button><button type="button" className="gh-profile" onClick={()=>onNavigate('pengaturan')}><img src={profile.avatarUrl} alt="" width="35" height="35"/><span>Profil</span></button></div></div>
      <div className="gh-greeting"><div><p>{greeting}, {profile.name.split(' ')[0]}.</p><h1>Kebun hari ini</h1></div><button type="button" className="gh-schedule-bell" aria-label={due.length?`Buka jadwal, ${due.length} kegiatan sudah waktunya`:'Buka jadwal perawatan'} onClick={()=>onNavigate('jadwal')}><Bell size={21}/>{due.length>0&&<span>{due.length}</span>}</button></div>
    </header>
    <div className="gh-columns">
      <div className="gh-primary">
        <section className="gh-garden" aria-label="Tanaman dan ternak Anda"><div className="gh-categories" role="group" aria-label="Kategori Pet">{(Object.keys(PET_CATEGORIES) as PetType[]).map(key=>{const Icon=icons[key];return <button type="button" key={key} aria-pressed={type===key} className={type===key?'is-active':''} onClick={()=>onSelectCategory(key)}><Icon size={19}/><span>{PET_CATEGORIES[key]}</span></button>;})}</div>
          <div className={`gh-habitat gh-habitat--${type}`}>
            {!ready?<div className="pet-habitat-empty"><Sprout size={48}/><h2>Pet sedang disiapkan</h2><p>Hubungi pengelola untuk mengaktifkan pengelolaan Pet. Tanya Tani tetap bisa digunakan.</p></div>:pet?<><div className="gh-habitat-heading"><div><span>{PET_CATEGORIES[type]} Anda</span><h2>{pet.nickname}</h2></div><button type="button" onClick={onPick}>Pilih Pet <ChevronRight size={15}/></button></div><HabitatPet key={pet.id} pet={pet} playback={playback} obscured={obscured||weather} onDetail={onDetail}/><div className="pet-habitat-caption"><strong>{petDescription(pet)}</strong>{pet.locationLabel&&<span>{pet.locationLabel}</span>}{!pet.ownershipConfirmed&&<button className="text-button" onClick={onDetail}>Perlu konfirmasi · Tinjau Pet</button>}<span className="pet-help">Ilustrasi dan indikator menggambarkan catatan virtual.</span></div></>:<div className="pet-habitat-empty"><Sprout size={48}/><h2>Belum ada Pet {PET_CATEGORIES[type].toLocaleLowerCase('id-ID')}</h2><p>Tambahkan tanaman atau hewan yang benar-benar Anda rawat.</p><button className="app-button" onClick={onAdd}><Plus size={18}/>Tambah Pet</button></div>}
          </div><div className="pet-home-links"><button onClick={()=>onNavigate('pet_saya')}><Sprout size={20}/><span><strong>Pet Saya</strong><small>{count} Pet aktif</small></span><ChevronRight size={18}/></button><button aria-label="Rawat Bersama" onClick={onBulk} disabled={!ready||!pets.some(p=>p.status==='active'&&p.ownershipConfirmed&&p.species.careActions.length)}><Users size={21}/><span><strong>Rawat Bersama</strong><small>Pilih Pet sejenis</small></span></button></div>
        </section>
        <section className="gh-main-actions" aria-label="Kegiatan utama"><button aria-label="Rawat" disabled={!ready||!pet||!pet.ownershipConfirmed} onClick={onCare}><span className="gh-action-art"><HomeActionIcon action="care"/></span><strong>Rawat</strong><span>Catat kegiatan</span></button><button aria-label="Foto kondisi" onClick={onPhoto}><span className="gh-action-art"><HomeActionIcon action="photo"/></span><strong>Foto kondisi</strong><span>Tanya Tani AI</span></button><button onClick={()=>onNavigate('jadwal')}><span className="gh-action-art"><HomeActionIcon action="schedule"/></span><strong>Jadwal</strong><span>Rutinitas harian</span></button></section>
        <section className="gh-more" aria-labelledby="more-heading"><h2 id="more-heading">Panduan & catatan</h2><div className="gh-feature-grid"><button disabled={!pet} onClick={onDetail}><BookOpen size={23}/><span>Panduan budidaya</span><ChevronRight size={17}/></button><button onClick={()=>onNavigate('jurnal')}><NotebookPen size={23}/><span>Jurnal perawatan</span><ChevronRight size={17}/></button><button onClick={()=>onNavigate('chat_history')}><History size={23}/><span>Riwayat konsultasi</span><ChevronRight size={17}/></button><button onClick={()=>setWeather(true)}><CloudSun size={23}/><span>Cuaca tani</span><ChevronRight size={17}/></button></div></section>
      </div>
      <div className="gh-support">
        <section className="gh-today" aria-labelledby="today-heading"><div className="section-title"><h2 id="today-heading">Jadwal hari ini</h2>{entries.length>0&&<button className="text-button" onClick={()=>onNavigate('jadwal')}>Lihat semua <ChevronRight size={16}/></button>}</div>{entries.length?<><p className="gh-today-count">{entries.length-pending.length} dari {entries.length} kegiatan selesai</p><InstanceScheduleItems entries={[...pending,...entries.filter(s=>s.doneOn===now.date)].slice(0,2)} today={now.date} onComplete={onComplete}/></>:<div className="gh-today-empty"><p>Belum ada jadwal perawatan.</p><button className="text-button" onClick={()=>onNavigate('jadwal')}>Buka jadwal <ChevronRight size={16}/></button></div>}</section>
        <section className="gh-journey" aria-label="Perjalanan tani"><button className="gh-journey-link" onClick={()=>onNavigate('rank_petani')}><span className="gh-journey-icon"><Trophy size={22}/></span><span><strong>Perjalanan tani</strong><small>{totalCareCount} kegiatan · {totalPoints} poin{streakDays?` · ${streakDays} hari rutin`:''}</small></span><ChevronRight size={18}/></button><button className={`gh-checkin ${dailyClaimed?'is-done':''}`} disabled={dailyClaimed} onClick={onReward}>{dailyClaimed?<><Check size={17}/>Kunjungan hari ini tercatat</>:<>Catat kunjungan hari ini <span>+5 poin</span></>}</button></section>
      </div>
    </div>
    {weather&&<PetDialogFrame title="Cuaca tani" onClose={()=>setWeather(false)}><div className="weather-placeholder"><CloudSun size={57}/><strong>Prakiraan belum terhubung</strong><p>Cek prakiraan resmi sebelum menyiram atau memupuk.</p></div><p>{profile.region||'Lokasi belum diatur'}</p><button className="app-button app-button--secondary" onClick={()=>onNavigate('edit_profile')}>Atur lokasi kebun</button></PetDialogFrame>}
  </main>;
}
