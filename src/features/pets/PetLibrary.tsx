import {useEffect,useState} from 'react';
import {ArrowLeft,ChevronRight,Layers3,MapPin,Plus,Search,Sprout,UserRound,Users} from 'lucide-react';
import type {Cultivation} from '../../api/memberTypes.ts';
import {pendingCultivationGuide} from '../../data/catalog.ts';
import type {CareOccurrence} from '../../api/careConditionTypes.ts';
import {ConditionDetails} from './condition/ConditionDetails.tsx';
import {PET_CATEGORIES,PET_CATEGORY_ICONS,PetVisual,quantityLabel} from './PetVisual.tsx';
import {PetPreview} from './PetPlayback.tsx';
import {PetDialogFrame,archiveLabels,type PetMutation} from './PetDialogs.tsx';
import {canAnimateOwnedPet} from './careAnimation.ts';
import type {PetAnimationStatus} from './animation/types.ts';
import type {PetType} from '../../types/index.ts';
import {useTutorialScene} from '../tutorial/tutorialScene.ts';
import {SpeciesOriginBadge} from './SpeciesOrigin.tsx';

export function PetLibrary({pets,ready,onBack,onAdd,onDetail,onBulk}:{pets:Cultivation[];ready:boolean;onBack:()=>void;onAdd:()=>void;onDetail:(pet:Cultivation)=>void;onBulk:()=>void}){
  const tutorial = useTutorialScene();
  const [listStatus,setStatus]=useState<'active'|'archived'>('active');
  const [category,setCategory]=useState<PetType|''>('');
  const [search,setSearch]=useState('');
  const status = tutorial ? tutorial.archivedList ? 'archived' : 'active' : listStatus;
  const active=pets.filter(pet=>pet.status==='active');
  const statusPets=status==='active'?active:pets.filter(pet=>pet.status==='archived');
  const categories=(Object.entries(PET_CATEGORIES) as [PetType,string][]).filter(([key])=>statusPets.some(pet=>pet.species.type===key));
  const selectedCategory=categories.some(([key])=>key===category)?category:'';
  const query=search.trim().toLocaleLowerCase('id-ID');
  const visible=statusPets.filter(pet=>(!selectedCategory||pet.species.type===selectedCategory)&&
    [pet.nickname,pet.species.name,pet.locationLabel].join(' ').toLocaleLowerCase('id-ID').includes(query));
  const individual=active.filter(pet=>pet.petMode==='individual').length;
  const unconfirmed=active.filter(pet=>!pet.ownershipConfirmed).length;
  const quantity=active.reduce((total,pet)=>total+pet.quantity,0);
  const stats=[
    {label:'Pet aktif',value:active.length,Icon:Sprout},
    {label:'Jenis budidaya',value:new Set(active.map(pet=>pet.species.id)).size,Icon:Layers3},
    {label:'Pet individual',value:individual,Icon:UserRound},
    {label:'Pet kelompok',value:active.length-individual,Icon:Users},
  ];
  return <main className="pet-library app-content">
    <header className="pet-library-header">
      <button type="button" className="icon-button" onClick={onBack} aria-label="Kembali ke beranda"><ArrowLeft aria-hidden="true"/></button>
      <div><h1>Pet Saya</h1><p>Kelola tanaman dan hewan yang Anda rawat.</p></div>
      {ready&&<button type="button" className="app-button" data-tour="pet-list.add-pet" onClick={onAdd}><Plus size={20} aria-hidden="true"/>Tambah Pet</button>}
    </header>
    {!ready?<p className="status-note status-note--warning">Pengelolaan Pet sedang disiapkan. Hubungi pengelola untuk mengaktifkan fitur ini.</p>:<>
      <section className="pet-overview" aria-label="Ringkasan Pet aktif">
        <dl className="pet-stat-grid">{stats.map(({label,value,Icon})=><div className="pet-stat" key={label}>
          <dt>{label}<Icon size={19} aria-hidden="true"/></dt><dd>{value.toLocaleString('id-ID')}</dd>
        </div>)}</dl>
        <dl className="pet-overview-secondary">
          <div><dt>Tanaman dan hewan terwakili</dt><dd>{quantity.toLocaleString('id-ID')}</dd></div>
          {unconfirmed>0&&<div className="pet-overview-review"><dt>Pet perlu konfirmasi</dt><dd>{unconfirmed.toLocaleString('id-ID')}</dd></div>}
        </dl>
      </section>
      <section className="pet-collection" aria-labelledby="pet-collection-title">
        <div className="pet-collection-header"><div><h2 id="pet-collection-title">Daftar Pet</h2><p role="status">{visible.length.toLocaleString('id-ID')} Pet ditampilkan</p></div>
          <button type="button" className="app-button app-button--secondary" onClick={onBulk}
            disabled={!active.some(pet=>pet.ownershipConfirmed&&pet.species.careActions.length)}><Users size={18} aria-hidden="true"/>Rawat Bersama</button>
        </div>
        {categories.length>1&&<div className="pet-category-filters" role="group" aria-label="Kategori Pet">
          <button type="button" aria-pressed={!selectedCategory} onClick={()=>setCategory('')}>Semua</button>
          {categories.map(([key,label])=>{const Icon=PET_CATEGORY_ICONS[key];return <button type="button" key={key}
            aria-pressed={selectedCategory===key} onClick={()=>setCategory(key)}><Icon size={17} aria-hidden="true"/>{label}</button>;})}
        </div>}
        <div className="pet-filters">
          <label className="pet-search"><span><Search size={18} aria-hidden="true"/>Cari Pet</span><input type="search" value={search}
            maxLength={120} placeholder="Nama, jenis, atau lokasi" onChange={e=>setSearch(e.target.value)}/></label>
          <div className="pet-category-filters pet-status-filters" role="group" aria-label="Status Pet">
            {(['active','archived'] as const).map(next=><button type="button" key={next} data-tour={next==='archived'?'pet-list.archived':undefined}
              aria-pressed={status===next} onClick={()=>{setStatus(next);setCategory('');}}>{next==='active'?'Aktif':'Arsip'}</button>)}
          </div>
        </div>
        <div className="pet-card-grid">{visible.map((pet,index)=><button type="button" className="pet-card"
          data-tour={tutorial&&index===0?'pet-list.tutorial-item':'pet-list.pet-item'} data-pet-id={pet.id} key={pet.id} onClick={()=>onDetail(pet)}>
          <span className="pet-card__visual" data-category={pet.species.type} aria-hidden="true"><PetVisual pet={pet} compact/></span>
          <span className="pet-card__copy"><strong>{pet.nickname}</strong>
            {pet.nickname===pet.species.name ? pet.species.type&&<span>{PET_CATEGORIES[pet.species.type]}</span> :
              <span>{pet.species.name}{pet.species.type&&(' · '+PET_CATEGORIES[pet.species.type])}</span>}
            <span>{pet.petMode==='group'?'Kelompok':'Individual'} · {quantityLabel(pet)}</span>
            {pet.locationLabel&&<span className="pet-location"><MapPin size={15} aria-hidden="true"/>{pet.locationLabel}</span>}
            <span className="pet-card__badges"><SpeciesOriginBadge additional={pet.species.additional}/>
              <span className={'pet-state '+(status==='archived'?'pet-state--archived':pet.ownershipConfirmed?'':'pet-state--review')}>
                {status==='archived'?'Diarsipkan':pet.ownershipConfirmed?'Aktif':'Perlu konfirmasi'}</span>
            </span>
          </span>
          <ChevronRight size={18} aria-hidden="true"/>
        </button>)}</div>
        {!visible.length&&<div className="pet-empty">
          <h3>{query||selectedCategory?'Belum ada Pet sesuai pilihan':status==='archived'?'Belum ada Pet di arsip':'Belum ada Pet aktif'}</h3>
          <p>{query||selectedCategory?'Coba kata pencarian atau kategori lain.':status==='archived'?'Pet yang diarsipkan dapat dilihat dan dipulihkan di sini.':'Gunakan Tambah Pet untuk mulai mencatat tanaman atau hewan yang Anda rawat.'}</p>
        </div>}
      </section>
    </>}
  </main>;
}
export function PetDetail({pet,sound,animationPaused=false,onToggleAnimation,mutate,onClose,onEdit,onArchive,onCare,onSchedule,onPhoto,onJournal,onPlan,planVersion,
  conditionStatus,occurrences=[],stale,onOpenOccurrence,onCultivationTutorial}:{
  pet:Cultivation;sound:boolean;animationPaused?:boolean;onToggleAnimation?:()=>void;mutate:PetMutation;onClose:()=>void;onEdit:()=>void;
  onArchive:()=>void;onCare:()=>void;onSchedule:()=>void;onPhoto:()=>void;onJournal:()=>void;onPlan?:()=>void;planVersion?:number;
  conditionStatus?:'absent'|'incompatible'|'ready';occurrences?:CareOccurrence[];stale?:boolean;onOpenOccurrence?:(item:CareOccurrence)=>void;
  onCultivationTutorial?:()=>void;
}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [animationStatus,setAnimationStatus]=useState<PetAnimationStatus>('loading');
  const [bundledGuide,setBundledGuide]=useState(false);
  const canOpenTutorial=!!onCultivationTutorial;
  useEffect(()=>{
    if(!canOpenTutorial||pet.species.guides.length)return;
    let active=true;
    void import('../../../backend/src/content/cultivation.ts').then(({findCultivationTutorial,findWrittenCultivationGuide})=>{
      if(active)setBundledGuide(!!(findCultivationTutorial(pet.species.slug)||findWrittenCultivationGuide(pet.species.slug)));
    }).catch(()=>{});
    return ()=>{active=false;};
  },[canOpenTutorial,pet.species.slug,pet.species.guides.length]);
  const names=pet.species.type==='tunas'?['Nutrisi','Air','Perawatan']:['Pakan',pet.species.type==='koki'?'Air':'Kandang','Perawatan'];
  return <PetDialogFrame title={pet.nickname} busy={busy} onClose={onClose}><PetPreview pet={pet} sound={sound} paused={animationPaused} onStatus={setAnimationStatus}/>
    {animationStatus==='ready'&&canAnimateOwnedPet(pet)&&onToggleAnimation&&<button type="button" className="text-button" data-tour="pet-detail.animation-control" aria-pressed={animationPaused} onClick={onToggleAnimation}>{animationPaused?'Lanjutkan animasi':'Jeda animasi'}</button>}
    <div className="pet-detail-identity">
      <SpeciesOriginBadge additional={pet.species.additional} full/>
      <p><strong>{pet.species.name}</strong>{pet.species.type&&` · ${PET_CATEGORIES[pet.species.type]}`}</p>
      <p>{pet.petMode==='group'?'Kelompok budidaya':pet.species.type==='tunas'?'Satu tanaman':'Satu ekor'} · {quantityLabel(pet)}</p>
    </div>
    {onCultivationTutorial && (bundledGuide||pet.species.guides.length>0||pet.species.additional) &&
      <button type="button" className="app-button app-button--secondary" onClick={onCultivationTutorial}>Pelajari cara budidaya</button>}
    <dl className="pet-detail-facts"><div><dt>Lokasi</dt><dd>{pet.locationLabel||'Belum diisi'}</dd></div><div><dt>Status</dt><dd>{pet.status==='archived'?'Arsip':pet.ownershipConfirmed?'Aktif':'Perlu konfirmasi'}</dd></div><div><dt>Mulai dicatat</dt><dd>{new Date(pet.startedAt).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'})}</dd></div>{pet.archivedAt&&<div><dt>Alasan arsip</dt><dd>{archiveLabels[pet.archiveReason||'']||'Tidak dicatat'}</dd></div>}</dl>
    {pet.species.status!=='published'&&<p className="status-note">Jenis ini sudah tidak tersedia untuk Pet baru. Pet Anda dan riwayatnya tetap disimpan.</p>}
    {!pet.ownershipConfirmed&&<p className="status-note">Tinjau catatan lama ini sebelum menambah perawatan atau jadwal.</p>}
    {onPlan&&<section className="care-detail-entry">
      <div><h3>Rencana perawatan</h3>{planVersion&&<p>Jadwal bawaan versi {planVersion} diterima</p>}</div>
      <button type="button" className="app-button app-button--secondary" data-tour="pet-detail.care-plan" onClick={onPlan}>Lihat rencana</button>
    </section>}
    <section data-tour="pet-detail.condition">
      {pet.condition?<ConditionDetails pet={pet} condition={pet.condition} items={occurrences} stale={stale} openOccurrence={onOpenOccurrence} onPhoto={onPhoto}/>:
        conditionStatus==='ready'?<p className="status-note">{pet.status==='archived'?'Jadwal Pet ini diarsipkan.':'Kondisi tersedia setelah kepemilikan dikonfirmasi.'}</p>:
          <div className="pet-metrics"><h3>Catatan perawatan virtual</h3>
            <p className="pet-help">{conditionStatus?'Penilaian berbasis jadwal menunggu pembaruan database.':'Indikator catatan perawatan virtual.'}</p>
            {(['stat1','stat2','stat3'] as const).map((key,i)=><label key={key}>{names[i]}<progress value={pet.metrics[key]} max={100}/><span>{pet.metrics[key]}/100</span></label>)}
          </div>}
    </section>
    <div className="pet-button-row"><button className="app-button" disabled={busy} data-tour="pet-detail.edit" onClick={onEdit}>{pet.ownershipConfirmed?'Ubah Pet':'Tinjau Pet'}</button>{pet.status==='active'?<><button className="app-button app-button--secondary" data-tour="pet-detail.care" disabled={!pet.ownershipConfirmed||busy} onClick={onCare}>Rawat</button><button className="app-button app-button--secondary" disabled={!pet.ownershipConfirmed||busy} onClick={onSchedule}>Jadwal Pet ini</button><button className="app-button app-button--secondary" disabled={busy} data-tour="pet-detail.archive" onClick={onArchive}>Arsipkan Pet</button></>:<button className="app-button app-button--secondary" disabled={busy} data-tour="pet-detail.restore" onClick={async()=>{setBusy(true);try{await mutate(`/cultivations/${pet.id}/restore`,'POST',{},'Pet dipulihkan. Periksa rencana dan jadwal Pet.');onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{busy?'Menyimpan…':'Pulihkan Pet'}</button>}<button className="app-button app-button--secondary" onClick={onPhoto}>Tanya kondisi ke AI</button><button className="app-button app-button--secondary" onClick={onJournal}>Lihat jurnal</button></div>
    {pet.status==='archived'&&<p className="pet-help">Catatan lama tetap tersimpan. Setelah pemulihan, aktifkan kembali jadwal sendiri yang masih diperlukan.</p>}
    <section className="pet-guides"><h3>Panduan {pet.species.name}</h3>{pet.species.guides.length?pet.species.guides.map((g,i)=><details key={`${g.title}-${i}`}><summary>{g.title}</summary><p>{g.bodyText}</p></details>):<p>{pet.species.additional?pendingCultivationGuide:'Belum ada panduan terbit untuk jenis ini.'}</p>}</section>
    {error&&<p role="alert">{error}</p>}
  </PetDialogFrame>;
}
