import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {Check,X} from 'lucide-react';
import {Dialog} from '../../components/ui/Dialog.tsx';
import {memberApi} from '../../api/memberApi.ts';
import type {Cultivation,MemberBootstrap} from '../../api/memberTypes.ts';
import type {PetType} from '../../types/index.ts';
import {PET_CATEGORIES,PET_CATEGORY_ICONS,PetVisual,petDescription,quantityLabel} from './PetVisual.tsx';
import {useTutorialScene} from '../tutorial/tutorialScene.ts';
import {HabitatBackground} from '../environment/HabitatBackground.tsx';
import {speciesDisplayName} from '../../../backend/src/modules/catalog/species-name.ts';
import {catalogImages,catalogPetType,pendingCultivationGuide,type Catalog} from '../../data/catalog.ts';

export type PetMutation=(path:string,method:'POST'|'PATCH'|'PUT',body:unknown,message?:string)=>Promise<MemberBootstrap>;
export function useRequestId(){
  const request=useRef({signature:'',id:''});
  return Object.assign((body:unknown)=>{const signature=JSON.stringify(body);if(signature!==request.current.signature)request.current={signature,id:crypto.randomUUID()};return request.current.id;},{reset:()=>{request.current={signature:'',id:''};}});
}
export function PetDialogFrame({title,children,onClose,busy=false}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean}){
  const id=useId();return <Dialog className="pet-dialog" labelledBy={id} dismissible={!busy} onClose={onClose}><div className="dialog-top"><h2 id={id} tabIndex={-1}>{title}</h2><button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label={`Tutup ${title.toLowerCase()}`}><X size={21}/></button></div>{children}</Dialog>;
}
interface Choice {slug:string;name:string;type:PetType;images:Record<string,string>;note?:string;additional?:boolean;hasGuide:boolean}
function catalogChoices(value:Catalog):Choice[]{
  return value.species.flatMap(s=>{
    const type=catalogPetType(value.categories,s.categoryId);
    return type&&s.available!==false?[{slug:s.slug,name:speciesDisplayName(s.slug,s.name),type,images:catalogImages(s.media),
      note:s.shortNote??undefined,additional:s.additional,hasGuide:!!s.guides?.length}]:[];
  });
}

export function PetForm({pet,type='tunas',initialSpecies,mutate,onClose,onCreated}:{pet?:Cultivation;type?:PetType;initialSpecies?:string;mutate:PetMutation;onClose:()=>void;onCreated?:(id:string)=>void}) {
  const tutorial = useTutorialScene();
  const confirming = !!pet && !pet.ownershipConfirmed;
  const [category,setCategory] = useState(type);
  const [choices,setChoices] = useState<Choice[]>([]);
  const [species,setSpecies] = useState(initialSpecies ?? '');
  const [search,setSearch] = useState('');
  const [loaded,setLoaded] = useState(!!pet);
  const [nickname,setNickname] = useState(pet?.nickname || '');
  const [mode,setMode] = useState<'individual'|'group'>(pet?.petMode || (tutorial?.panel==='add-group'?'group':'individual'));
  const [catalogAttempt,setCatalogAttempt] = useState(0);
  const [quantity,setQuantity] = useState(String(pet?.quantity || 1));
  const [location,setLocation] = useState(pet?.locationLabel || '');
  const [confirmed,setConfirmed] = useState(false);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const submitting = useRef(false);
  const choiceId = useId();
  const requestId = useRequestId();

  useEffect(() => {
    if (pet) return;
    let active = true;
    memberApi<Catalog>('/catalog').then(value => {
      if (active) {
        const available = catalogChoices(value);
        setChoices(available);
        const preselected = initialSpecies && available.find(choice=>choice.slug===initialSpecies);
        if (preselected) setCategory(preselected.type);
        setLoaded(true);
      }
    }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [pet,catalogAttempt,initialSpecies]);

  const options = choices.filter(choice => choice.type === category);
  const query = search.trim().toLocaleLowerCase('id-ID');
  const shownOptions = options.filter(choice=>`${choice.name} ${choice.note??''}`.toLocaleLowerCase('id-ID').includes(query));
  const selected = options.find(choice => choice.slug === species) || (!query ? options[0] : undefined);
  const previewSpecies = pet?.species || selected;
  const plant = (previewSpecies?.type || category) === 'tunas';
  const previewQuantity = mode === 'individual' ? 1 : Number(quantity);
  const validPreviewQuantity = Number.isInteger(previewQuantity) && previewQuantity >= 1 && previewQuantity <= 1000000;

  return <PetDialogFrame title={pet ? (confirming ? 'Tinjau Pet' : 'Ubah Pet') : 'Tambah Pet'} onClose={onClose} busy={busy}>
    <p>{pet ? 'Identitas dan riwayat Pet ini tetap tersimpan.' : 'Pilih tanaman atau hewan yang Anda miliki atau rawat.'}</p>
    <form className="pet-form" onSubmit={async event => {
      event.preventDefault();
      if (submitting.current) return;
      submitting.current=true;
      setError('');
      setBusy(true);
      const body = {nickname:nickname.trim() || (pet ? pet.species.name : undefined),pet_mode:mode,quantity:mode === 'individual' ? 1 : Number(quantity),location_label:location.trim()};
      try {
        if (pet) {
          await mutate(`/cultivations/${pet.id}${confirming ? '/confirm' : ''}`,confirming ? 'POST' : 'PATCH',
            {...body,...(confirming ? {ownership_confirmed:confirmed} : {})},confirming ? 'Pet dikonfirmasi.' : 'Pet diperbarui.');
        } else {
          if (!selected) throw new Error('Pilih jenis budidaya yang tersedia.');
          const payload = {...body,species_slug:selected.slug,ownership_confirmed:confirmed};
          const result=await mutate('/cultivations','POST',{...payload,client_request_id:requestId(payload)},'Pet ditambahkan.');
          if (result.createdCultivationId&&onCreated) {onCreated(result.createdCultivationId);return;}
        }
        onClose();
      } catch (error) { setError((error as Error).message); }
      finally { submitting.current=false;setBusy(false); }
    }}>
      {!pet && <>
        <fieldset className="pet-visual-options" disabled={busy} data-tour="add-pet.category">
          <legend>Kategori</legend>
          <div className="pet-category-options">
            {(Object.entries(PET_CATEGORIES) as [PetType,string][]).map(([key,label]) => {
              const Icon = PET_CATEGORY_ICONS[key];
              return <label key={key} className={category === key ? 'is-selected' : ''}>
                <input type="radio" name="pet-category" value={key} checked={category === key} onChange={() => {setCategory(key);setSpecies('');setSearch('');}} />
                <Icon size={22} aria-hidden="true" /><span>{label}</span>
              </label>;
            })}
          </div>
        </fieldset>
        <fieldset className="pet-visual-options" disabled={busy || !loaded} data-tour="add-pet.species">
          <legend>Jenis budidaya</legend>
          {!!options.length && <label className="pet-catalog-search">Cari jenis budidaya
            <input type="search" value={search} maxLength={100} placeholder="Contoh: Tomat" onChange={event=>{setSearch(event.target.value);setSpecies('');}} />
          </label>}
          <div className="pet-species-options">
            {shownOptions.map(choice => <label key={choice.slug} className={selected?.slug === choice.slug ? 'is-selected' : ''}>
              <input type="radio" name="pet-species" value={choice.slug} aria-label={choice.name}
                aria-describedby={choice.note||choice.additional?`${choiceId}-${choice.slug}`:undefined}
                checked={selected?.slug === choice.slug} onChange={() => setSpecies(choice.slug)} />
              <span aria-hidden="true"><PetVisual pet={{species:choice,visualState:'normal'}} compact /></span>
              <strong>{choice.name}</strong>
              {(choice.note||choice.additional)&&<span className="pet-species-note" id={`${choiceId}-${choice.slug}`}>
                {choice.note}{choice.additional&&<small>Jenis tambahan</small>}
              </span>}
              {selected?.slug === choice.slug && <Check className="pet-choice-check" size={17} aria-hidden="true" />}
            </label>)}
          </div>
          {!options.length && <p className="pet-help" role="status">{loaded ? 'Belum ada jenis tersedia di kategori ini.' : error ? 'Katalog belum dapat dimuat.' : 'Memuat katalog…'}</p>}
          {!!options.length && !shownOptions.length && <p className="pet-help" role="status">Tidak ada jenis yang cocok dengan pencarian.</p>}
        </fieldset>
      </>}
      {previewSpecies && <section className={`pet-form-preview pet-form-preview--${previewSpecies.type || 'tunas'}`} aria-label="Pratinjau Pet" data-tour="add-pet.preview">
        <div className="pet-form-preview__visual">
          <HabitatBackground type={previewSpecies.type || 'tunas'} />
          <PetVisual key={previewSpecies.slug} pet={{species:previewSpecies,visualState:'normal'}} animated={!pet} paused={busy} sound={false} />
        </div>
        <div className="pet-form-preview__copy">
          <span className="pet-form-preview__label">Pratinjau Pet</span>
          <strong>{nickname.trim() || previewSpecies.name}</strong>
          <span>{previewSpecies.name}</span>
          <span>{mode === 'individual' ? (plant ? 'Satu tanaman' : 'Satu ekor') : 'Kelompok'} · {validPreviewQuantity ? quantityLabel({species:previewSpecies,quantity:previewQuantity}) : 'Isi jumlah kelompok'}</span>
          {pet && <small>Jenis budidaya tetap</small>}
        </div>
      </section>}
      {!pet&&selected?.additional&&!selected.hasGuide&&<p className="pet-help">{pendingCultivationGuide}</p>}
      <label data-tour="add-pet.name">Nama Pet <span className="pet-help" id={`${choiceId}-nickname`}>(opsional)</span>
        <input aria-label="Nama Pet" aria-describedby={`${choiceId}-nickname`} maxLength={120} value={nickname} disabled={busy}
        placeholder={previewSpecies?.name ?? 'Nama panggilan Pet'} onChange={event=>setNickname(event.target.value)} /></label>
      <fieldset disabled={busy} data-tour="add-pet.representation"><legend>Pet ini mewakili</legend><div className="pet-mode-options">
        <label><input type="radio" name="pet-mode" value="individual" checked={mode === 'individual'} onChange={() => {setMode('individual');setQuantity('1');}} />{plant ? 'Satu tanaman' : 'Satu ekor'}</label>
        <label><input type="radio" name="pet-mode" value="group" checked={mode === 'group'} onChange={() => setMode('group')} />{plant ? 'Kelompok tanaman' : 'Kelompok budidaya'}</label>
      </div></fieldset>
      {mode === 'group' && <>
        <label data-tour="add-pet.quantity">Jumlah {plant ? 'tanaman' : 'hewan'}<input type="number" inputMode="numeric" min={1} max={1000000} step={1} required value={quantity} disabled={busy} onChange={event => setQuantity(event.target.value)} /></label>
        <p className="pet-help">Kelompok boleh berjumlah satu. Perawatan dicatat satu kali per Pet. Perubahan jumlah tidak mengubah catatan lama.</p>
      </>}
      <label>Lokasi <span className="pet-help">(opsional)</span><input maxLength={160} value={location} disabled={busy} onChange={event => setLocation(event.target.value)} placeholder="Contoh: Pekarangan depan" /></label>
      {(!pet || confirming) && <label className="pet-check"><input type="checkbox" required checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} /><span>Saya benar-benar memiliki atau merawat tanaman / hewan ini.</span></label>}
      {error && <p className="status-note status-note--warning" role="alert">{error}</p>}
      {!pet && !loaded && error && <button type="button" className="app-button app-button--secondary" onClick={() => {setError('');setCatalogAttempt(attempt => attempt + 1);}}>Muat ulang katalog</button>}
      <button className="app-button app-button--wide pet-form-submit" data-tour="add-pet.submit" disabled={busy || (!pet && (!loaded || !selected))}>{busy ? 'Menyimpan…' : confirming ? 'Konfirmasi Pet' : pet ? 'Simpan perubahan' : 'Tambahkan Pet'}</button>
    </form>
  </PetDialogFrame>;
}
export function PetPicker({pets,type,selectedId,onPick,onAdd,onManage,onClose}:{pets:Cultivation[];type:PetType;selectedId?:string;onPick:(pet:Cultivation)=>Promise<unknown>;onAdd:()=>void;onManage:()=>void;onClose:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[search,setSearch]=useState('');const available=pets.filter(p=>p.status==='active'&&p.species.type===type&&`${p.nickname} ${p.species.name} ${p.locationLabel}`.toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID')));
  return <PetDialogFrame title={`Pilih Pet · ${PET_CATEGORIES[type]}`} onClose={onClose} busy={busy}><label className="pet-filter-label">Cari Pet<input className="pet-picker-search" type="search" value={search} maxLength={120} disabled={busy} onChange={e=>setSearch(e.target.value)} placeholder="Nama, jenis, atau lokasi"/></label><div className="pet-picker">{available.map(p=><button type="button" disabled={busy} key={p.id} aria-pressed={p.id===selectedId} onClick={async()=>{setBusy(true);try{await onPick(p);onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><PetVisual pet={p} compact/><span><strong>{p.nickname}</strong><small>{petDescription(p)}</small>{p.id===selectedId&&<small className="pet-picker-selected"><Check size={15} aria-hidden="true"/>Dipilih</small>}<small>{p.locationLabel||'Lokasi belum diisi'}{!p.ownershipConfirmed?' · Perlu konfirmasi':''}</small></span></button>)}</div>{!available.length&&<p>{search?'Tidak ada Pet sesuai pencarian.':'Belum ada Pet aktif di kategori ini.'}</p>}{error&&<p role="alert">{error}</p>}<div className="pet-button-row"><button className="app-button" disabled={busy} onClick={onAdd}>Tambah Pet</button><button className="app-button app-button--secondary" disabled={busy} onClick={onManage}>Buka Pet Saya</button></div></PetDialogFrame>;
}
export const archiveLabels:Record<string,string>={harvested:'Sudah panen',sold:'Sudah dijual',no_longer_cared:'Tidak lagi dirawat',died:'Mati',incorrect:'Salah mencatat',other:'Lainnya'};
export function PetArchive({pet,mutate,onClose}:{pet:Cultivation;mutate:PetMutation;onClose:()=>void}){
  const [reason,setReason]=useState('harvested'),[busy,setBusy]=useState(false),[error,setError]=useState('');return <PetDialogFrame title="Arsipkan Pet" busy={busy} onClose={onClose}><p><strong>{pet.nickname}</strong> ({quantityLabel(pet)}) akan dipindahkan ke arsip. Jadwalnya dinonaktifkan; riwayat tetap tersimpan.</p><form className="pet-form" data-tour="pet-archive.review" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await mutate(`/cultivations/${pet.id}/archive`,'POST',{reason},'Pet diarsipkan.');onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><label>Alasan<select value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}>{Object.entries(archiveLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>{error&&<p role="alert">{error}</p>}<button className="app-button" disabled={busy}>{busy?'Menyimpan…':'Arsipkan Pet'}</button></form></PetDialogFrame>;
}
