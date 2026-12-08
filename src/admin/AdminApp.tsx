import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Leaf, LogOut, Plus, ArrowLeft, LayoutDashboard, Sprout, ListChecks, BookOpen, Settings2, Menu, X, Layers3, CheckCircle2, FilePenLine, Users, Film, Eye, EyeOff, MessageCircle } from 'lucide-react';
import {AIDiagnostics} from './AIDiagnostics.tsx';
import {ScheduleReadiness} from './ScheduleReadiness.tsx';
import {DashboardReadiness} from './DashboardReadiness.tsx';
import {Members} from './Members.tsx';
import {PetAnimationMetadata, PetAnimationPreview, petAnimationPreviewPath} from './PetAnimationPreview.tsx';
import { api, ApiError } from './api.ts';
import { AdminLink } from './AdminLink.tsx';
import './admin.css';
import './admin-refined.css';

type Row = Record<string, any>;
const CareProfiles = lazy(()=>import('./CareProfiles.tsx').then(module=>({default:module.CareProfiles})));
const AIPlayground = lazy(()=>import('./AIPlayground.tsx').then(module=>({default:module.AIPlayground})));
const CultivationPreview = lazy(()=>import('./CultivationPreview.tsx').then(module=>({default:module.CultivationPreview})));
const cultivationPreviewPath = '/admin/guides/tutorials';
const navigation = [
  { url: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { url: '/admin/pets', label: 'Katalog Pet & Kategori', icon: Sprout },
  { url: '/admin/care-actions', label: 'Tindakan Perawatan', icon: ListChecks },
  { url: '/admin/care-profiles', label: 'Standar Perawatan', icon: BookOpen },
  { url: '/admin/guides', label: 'Panduan Budidaya', icon: BookOpen },
  { url: '/admin/members', label: 'Kelola Anggota KWT', icon: Users },
  { url: petAnimationPreviewPath, label: 'Pratinjau Animasi Pet', icon: Film },
  { url: '/admin/ai-playground', label: 'Uji Tanya Tani', icon: MessageCircle },
  { url: '/admin/settings', label: 'Pengaturan', icon: Settings2 },
];
const statusOptions = [['draft','Draf'],['published','Terbit'],['archived','Arsip']];
const labels: Record<string,string> = { name:'Nama',slug:'Slug',category_id:'Kategori',scientific_name:'Nama ilmiah',short_note:'Catatan singkat',description:'Deskripsi',status:'Status',sort_order:'Urutan tampil',parent_id:'Kategori induk',habitat_key:'Habitat',is_active:'Aktif',code:'Kode',icon_key:'Ikon',species_id:'Jenis budidaya',title:'Judul',guide_type:'Jenis panduan',body_text:'Isi panduan' };
const fieldSets: Record<string,string[]> = {
  species: ['name','slug','category_id','scientific_name','short_note','description','status','sort_order'],
  categories: ['name','slug','parent_id','habitat_key','sort_order','is_active'],
  'care-actions': ['name','code','description','icon_key','is_active'],
  guides: ['species_id','title','guide_type','body_text','status','sort_order'],
};
function ErrorNote({ text }: { text: string }) { return text ? <p className="admin-error" role="alert">{text}</p> : null; }
const adminLocation = () => window.location.pathname + window.location.search + window.location.hash;

export default function AdminApp() {
  const [user,setUser] = useState<Row | null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [menuOpen,setMenuOpen] = useState(false);
  const [location,setLocation] = useState(adminLocation);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const route = new URL(location, window.location.origin);
  const path = route.pathname.replace(/\/$/,'') || '/admin';
  useEffect(() => {
    document.title = 'Dewi Sri - Admin';
    api('/auth/me').then(value => {
      setUser(value);
      if (window.location.pathname === '/admin/login') window.location.replace('/admin');
    }).catch(err => { if (!(err instanceof ApiError && err.status===401)) setError(err.message); })
      .finally(() => setLoading(false));
  },[]);
  useEffect(() => {
    const onNavigate = () => {
      setMenuOpen(false);
      const next = adminLocation();
      if (next === location && !window.location.hash) mainRef.current?.focus({ preventScroll: true });
      setLocation(next);
    };
    window.addEventListener('popstate', onNavigate);
    return () => window.removeEventListener('popstate', onNavigate);
  }, [location]);
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const hash = new URL(location, window.location.origin).hash.slice(1);
    main.focus({ preventScroll: true });
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    const revealTarget = () => {
      const target = document.getElementById(hash);
      if (!target) return false;
      target.scrollIntoView({ behavior: 'instant' });
      return true;
    };
    if (revealTarget()) return;
    const observer = new MutationObserver(() => { if (revealTarget()) observer.disconnect(); });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [location, user]);
  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMenuOpen(false); menuButtonRef.current?.focus(); }
      if (event.key === 'Tab') {
        const controls = Array.from(document.querySelectorAll<HTMLElement>('.admin-layout nav a, .admin-layout nav button'));
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.querySelector<HTMLElement>('.admin-layout nav a')?.focus();
    return () => { document.removeEventListener('keydown', onKeyDown); document.body.style.overflow = previousOverflow; };
  }, [menuOpen]);
  if (loading) return <main className="admin-shell admin-loading"><p role="status">Memeriksa sesi…</p></main>;
  if (!user) return <Login initialError={error} />;
  const known = navigation.some(({url}) => url===path) || path==='/admin/categories' || path===cultivationPreviewPath;
  const logout = async () => { try { await api('/auth/logout','POST'); window.location.replace('/admin/login'); } catch(err) { setError((err as Error).message); } };
  return <div className="admin-shell"><a className="admin-skip" href="#admin-main">Lewati navigasi</a>
    <header className="admin-header"><AdminLink href="/admin" className="admin-brand"><span className="admin-brand-mark"><Leaf aria-hidden="true" /></span><span>Dewi Sri<small>Ruang administrator</small></span></AdminLink><button ref={menuButtonRef} className="admin-menu-toggle" type="button" aria-label={menuOpen ? 'Tutup menu administrasi' : 'Buka menu administrasi'} aria-expanded={menuOpen} aria-controls="admin-navigation" onClick={() => setMenuOpen(value => !value)}>{menuOpen ? <X size={22} /> : <Menu size={22} />}<span>Menu</span></button></header>
    {menuOpen && <button type="button" className="admin-nav-backdrop" aria-label="Tutup menu administrasi" onClick={() => { setMenuOpen(false); menuButtonRef.current?.focus(); }} />}
    <div className="admin-layout"><nav id="admin-navigation" className={menuOpen ? 'is-open' : ''} aria-label="Administrasi" role={menuOpen ? 'dialog' : undefined} aria-modal={menuOpen ? true : undefined}><AdminLink href="/admin" className="admin-brand admin-sidebar-brand"><span className="admin-brand-mark"><Leaf aria-hidden="true" /></span><span>Dewi Sri<small>Ruang administrator</small></span></AdminLink><p className="admin-nav-caption">Katalog budidaya</p><div className="admin-nav-links">{navigation.map(({url,label,icon:Icon}) => <AdminLink key={url} href={url} aria-current={(path===url || (url==='/admin/pets' && path==='/admin/categories') || (url==='/admin/guides' && path===cultivationPreviewPath)) ? 'page' : undefined}><Icon size={19} aria-hidden="true" /><span>{label}</span></AdminLink>)}</div><div className="admin-nav-account"><span className="admin-account-avatar" aria-hidden="true">{String(user.name || 'A').slice(0, 1).toUpperCase()}</span><span><strong>{user.name}</strong><small>Administrator</small></span></div><button type="button" className="admin-logout" onClick={logout}><LogOut size={18} />Keluar</button></nav>
      <main id="admin-main" tabIndex={-1} ref={mainRef}><p className="admin-eyebrow">Ruang kerja internal · {user.name}</p><ErrorNote text={error} />
        {!known ? <><h1>Halaman tidak ditemukan</h1><AdminLink href="/admin">Kembali ke dashboard</AdminLink></> : path==='/admin' ? <Dashboard /> : path==='/admin/members' ? <Members /> : path==='/admin/care-profiles' ? <Suspense fallback={<p role="status">Memuat standar perawatan…</p>}><CareProfiles/></Suspense> : path===petAnimationPreviewPath ? <PetAnimationPreview suspended={menuOpen} /> : path===cultivationPreviewPath ? <Suspense fallback={<p role="status">Memuat pratinjau…</p>}><CultivationPreview suspended={menuOpen}/></Suspense> : path==='/admin/settings' ? <Settings /> : path==='/admin/ai-playground' ? <Suspense fallback={<p role="status">Memuat percakapan uji…</p>}><AIPlayground/></Suspense> : <Manager key={path+route.search} resource={path==='/admin/pets' ? 'species' : path.split('/').pop()!} />}
      </main></div>
  </div>;
}

function Login({ initialError }: { initialError: string }) {
  const [error,setError]=useState(initialError), [busy,setBusy]=useState(false);
  const [showPassword, setShowPassword] = useState(false);
  return <main className="admin-shell admin-login">
    <section className="admin-login-panel" aria-labelledby="admin-login-title">
      <div className="admin-brand"><span className="admin-brand-mark"><Leaf aria-hidden="true" /></span><span>Dewi Sri<small>Ruang administrator</small></span></div>
      <div className="admin-login-heading"><h1 id="admin-login-title">Masuk administrator</h1><p>Kelola katalog budidaya, panduan, dan akun anggota KWT.</p></div>
      <form onSubmit={async event => {
        event.preventDefault();
        setBusy(true);
        setError('');
        const data = new FormData(event.currentTarget);
        try {
          await api('/auth/login', 'POST', { email: data.get('email'), password: data.get('password') });
          window.location.replace('/admin');
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}>
        <label htmlFor="admin-login-email">Email
          <input id="admin-login-email" name="email" type="email" autoComplete="username" autoCapitalize="none" required maxLength={191} />
        </label>
        <div className="admin-login-field">
          <label htmlFor="admin-login-password">Kata sandi</label>
          <div className="admin-login-password">
            <input id="admin-login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={200} />
            <button type="button" aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-controls="admin-login-password" onClick={() => setShowPassword(value => !value)}>
              {showPassword ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <ErrorNote text={error} />
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
      </form>
      <p className="admin-muted">Gunakan akun administrator yang disiapkan pengembang.</p>
      <a className="admin-login-back" href="/"><ArrowLeft size={17} aria-hidden="true" />Kembali ke aplikasi</a>
    </section>
    <div className="admin-login-art" aria-hidden="true"><img src="/assets/generated/garden.webp" alt="" width="768" height="512" fetchPriority="high" /></div>
  </main>;
}

function Dashboard() {
  const [data,setData]=useState<Row | null>(null), [error,setError]=useState('');
  useEffect(() => { api('/dashboard').then(setData).catch(err => setError(err.message)); },[]);
  const metrics = [
    { key: 'species', label: 'Jenis dalam katalog', icon: Sprout },
    { key: 'categories', label: 'Kategori aktif', icon: Layers3 },
    { key: 'published', label: 'Jenis terbit', icon: CheckCircle2 },
    { key: 'draft', label: 'Jenis draf', icon: FilePenLine },
    { key: 'guides', label: 'Panduan', icon: BookOpen },
  ];
  return <><div className="admin-page-heading"><div><p className="admin-kicker">Ikhtisar katalog</p><h1>Dashboard katalog</h1><p>Kelola jenis budidaya dan panduan yang tampil di aplikasi.</p></div><AdminLink className="admin-primary-link" href="/admin/pets?create=1"><Plus size={18} />Tambah jenis</AdminLink></div><ErrorNote text={error} />{!data && !error && <p className="admin-state" role="status">Memuat ringkasan…</p>}{data && <>
    <dl className="admin-stats">{metrics.map(({key,label,icon:Icon},index) => <div key={key} className={index === 0 ? 'admin-stat-primary' : ''}><span className="admin-stat-icon"><Icon size={20} aria-hidden="true" /></span><dt>{label}</dt><dd>{data[key]}</dd></div>)}</dl>
    {data.readiness&&<DashboardReadiness data={data.readiness}/>}
    {data.memberPets&&<section className="admin-panel" aria-labelledby="admin-dashboard-pets"><h2 id="admin-dashboard-pets">Pet milik anggota</h2>{data.memberPets.ready?<p>{data.memberPets.active} aktif · {data.memberPets.individual} individual · {data.memberPets.group} kelompok · {data.memberPets.archived} arsip · {data.memberPets.unconfirmed} perlu konfirmasi</p>:<p>Skema Pet belum sesuai. Periksa kesiapan di Pengaturan.</p>}<AdminLink href="/admin/members">Lihat Pet Anggota</AdminLink></section>}
    <div className="admin-dashboard-grid"><section className="admin-panel"><div className="admin-section-heading"><div><p className="admin-kicker">Aktivitas katalog</p><h2>Jenis yang baru diperbarui</h2></div><AdminLink href="/admin/pets">Lihat semua</AdminLink></div><div className="admin-list admin-recent-list">{data.recent.length ? data.recent.map((item:Row) => <article key={item.id}><span className="admin-list-mark"><Sprout size={19} aria-hidden="true" /></span><div className="admin-list-copy"><strong>{item.name}</strong><span>Diperbarui {new Date(item.updated_at).toLocaleDateString('id-ID')}</span></div><span className={`admin-badge admin-badge--${item.status}`}>{statusOptions.find(([key])=>key===item.status)?.[1] || item.status}</span></article>) : <p className="admin-empty">Belum ada jenis budidaya dalam katalog.</p>}</div></section>
    <section className="admin-panel admin-quick-panel"><p className="admin-kicker">Akses cepat</p><h2>Kelola isi aplikasi</h2><div className="admin-shortcuts"><AdminLink href="/admin/categories"><Layers3 size={19} />Kelola Kategori</AdminLink><AdminLink href="/admin/guides"><BookOpen size={19} />Kelola Panduan</AdminLink><AdminLink href="/admin/care-actions"><ListChecks size={19} />Tindakan Perawatan</AdminLink></div></section></div>
  </>}</>;
}

function Manager({ resource }: { resource: string }) {
  const defaults = { name:'',slug:'',category_id:'',parent_id:null,habitat_key:null,is_active:true,status:'draft',sort_order:0,species_id:'',title:'',guide_type:'budidaya',body_text:'',code:'',icon_key:'plant' };
  const [rows,setRows]=useState<Row[]>([]), [categories,setCategories]=useState<Row[]>([]), [species,setSpecies]=useState<Row[]>([]);
  const [edit,setEdit]=useState<Row | null>(() => new URLSearchParams(window.location.search).has('create') ? { ...defaults } : null), [error,setError]=useState(''), [message,setMessage]=useState(''), [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [query,setQuery]=useState(''),[category,setCategory]=useState(''),[status,setStatus]=useState('');
  const reload = async () => { const [items,cats,pets] = await Promise.all([api(`/${resource}`),api('/categories'),api('/species')]);setRows(items);setCategories(cats);setSpecies(pets); };
  useEffect(() => { reload().catch(err => setError(err.message)).finally(()=>setLoading(false)); },[resource]);
  const title: Record<string,string>={ species:'Katalog Pet',categories:'Kelola Kategori','care-actions':'Tindakan Perawatan',guides:'Panduan Budidaya' };
  const open = async (row: Row) => { setError('');setMessage('');try { setEdit(resource==='species' ? await api(`/species/${row.id}`) : row); } catch(err) {setError((err as Error).message);} };
  const filteredRows = rows.filter(row=>(row.name||row.title||'').toLocaleLowerCase().includes(query.toLocaleLowerCase())&&(!category||row.category_id===category)&&(!status||row.status===status));
  return <><div className="admin-page-heading"><div><p className="admin-kicker">Pengelolaan katalog</p><h1>{title[resource]}</h1><p>{resource === 'species' ? 'Atur jenis budidaya yang dapat dipakai anggota untuk membuat Pet.' : resource === 'categories' ? 'Susun kelompok budidaya yang tampil di aplikasi.' : resource === 'care-actions' ? 'Atur tindakan yang dapat dipilih saat merawat.' : 'Tulis dan terbitkan panduan untuk jenis budidaya.'}</p></div></div>{['species','categories'].includes(resource) && <div className="admin-tabs"><AdminLink href="/admin/pets" aria-current={resource==='species' ? 'page' : undefined}>Jenis budidaya</AdminLink><AdminLink href="/admin/categories" aria-current={resource==='categories' ? 'page' : undefined}>Kategori</AdminLink></div>}
    {resource==='guides' && <div className="admin-tabs" role="navigation" aria-label="Jenis panduan"><AdminLink href="/admin/guides" aria-current="page">Panduan tertulis</AdminLink><AdminLink href={cultivationPreviewPath}>Tutorial animasi</AdminLink></div>}
    <ErrorNote text={error} />{message && <p className="admin-success" role="status">{message}</p>}
    {edit ? <section className="admin-editor"><button className="admin-back" type="button" onClick={()=>setEdit(null)}><ArrowLeft size={18} />Kembali ke daftar</button><h2>{edit.id ? 'Edit' : 'Tambah'} {resource==='species' ? 'jenis budidaya' : title[resource]}</h2>
      <form onSubmit={async event => { event.preventDefault(); setBusy(true);setError('');try { const body=Object.fromEntries(fieldSets[resource].map(key=>[key,edit[key] ?? (['parent_id','habitat_key','scientific_name','short_note','description'].includes(key) ? null : '')]));
        if(resource==='species'&&typeof edit.config_json?.additionalPet==='boolean') body.config_json=edit.config_json;
        const result=await api(`/${resource}${edit.id ? `/${edit.id}` : ''}`, edit.id ? 'PATCH':'POST',body); await reload();setMessage('Perubahan tersimpan.');
        if(resource==='species') setEdit(await api(`/species/${result.id}`)); else setEdit(null);
      }catch(err){setError((err as Error).message);}finally{setBusy(false);} }}>
        <div className="admin-fields">{fieldSets[resource].map(key=>{
          let options: string[][] | undefined;
          if(key==='status') options=statusOptions;
          if(key==='category_id' || key==='parent_id') options=categories.filter(c=>key!=='parent_id'||c.id!==edit.id).map(c=>[c.id,c.name]);
          if(key==='species_id') options=species.map(s=>[s.id,s.name]);
          if(key==='habitat_key') options=[['kebun','Kebun'],['kolam','Kolam'],['kandang','Kandang'],['ternak','Halaman ternak']];
          if(key==='icon_key') options=[['water','Air'],['plant','Tanaman'],['sun','Cahaya'],['feed','Pakan'],['clean','Bersih']];
          const required=['name','slug','category_id','species_id','title','body_text','code','guide_type','status','icon_key'].includes(key);
          return <div key={key} className={`admin-field ${['body_text','description'].includes(key) ? 'wide' : ''}`}>
            {(key === fieldSets[resource][0] || (resource === 'species' && key === 'status')) && <h3 className="admin-field-heading">{key === 'status' ? 'Penerbitan' : resource === 'species' ? 'Informasi dasar' : resource === 'categories' ? 'Informasi kategori' : resource === 'guides' ? 'Isi panduan' : 'Rincian tindakan'}</h3>}
            <label>{labels[key]}{key==='is_active' ? <input type="checkbox" checked={!!edit[key]} onChange={e=>setEdit({...edit,[key]:e.target.checked})} /> : options ? <select value={edit[key] ?? ''} required={required} onChange={e=>setEdit({...edit,[key]:e.target.value || null})}><option value="">{required ? 'Pilih…' : 'Tanpa induk / ikuti induk'}</option>{options.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select> : ['body_text','description'].includes(key) ? <textarea rows={key==='body_text'?10:4} required={required} maxLength={key==='body_text'?100000:resource==='species'?20000:255} value={edit[key] || ''} onChange={e=>setEdit({...edit,[key]:e.target.value})} /> : <input pattern={key==='slug' ? '[a-z0-9]+(?:-[a-z0-9]+)*' : key==='code' ? '[a-z0-9_]+' : undefined} type={key==='sort_order' ? 'number':'text'} min={0} max={key==='sort_order'?100000:undefined} required={required} maxLength={key==='short_note'?255:key==='slug'||key==='name'?120:200} value={edit[key] ?? ''} onChange={e=>setEdit({...edit,[key]:key==='sort_order'?Number(e.target.value):e.target.value})} />}</label></div>;
        })}{resource==='species'&&<label>Jenis tambahan<input type="checkbox" checked={edit.config_json?.additionalPet===true}
          onChange={event=>setEdit({...edit,config_json:{...edit.config_json,additionalPet:event.target.checked}})}/></label>}</div>
        <button className="primary" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</button>
      </form>{resource==='categories' && <p className="admin-muted">Kategori induk menentukan habitat. Pilih habitat untuk kategori utama. Kategori yang dipakai tetap disimpan; nonaktifkan untuk menyembunyikannya.</p>}
      {resource==='species' && (edit.id ? <SpeciesExtras id={edit.id} detail={edit} onChanged={async()=>setEdit(await api(`/species/${edit.id}`))} /> : <p className="admin-muted">Simpan jenis sebagai draf dahulu untuk menambahkan ilustrasi dan tindakan.</p>)}
    </section> : <><div className="admin-toolbar"><label>Cari<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nama atau judul" /></label><button className="primary" type="button" onClick={()=>{setEdit({...defaults});setError('');setMessage('');}}><Plus size={18} />Tambah {resource === 'species' ? 'jenis budidaya' : resource === 'categories' ? 'kategori' : resource === 'guides' ? 'panduan' : 'tindakan'}</button></div>
      {resource==='species' && <div className="admin-fields"><label>Filter kategori<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Semua kategori</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Filter status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Semua status</option>{statusOptions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>}
      {loading && <p className="admin-state" role="status">Memuat data…</p>}<div className="admin-list admin-manager-list">{filteredRows.map(row=><article key={row.id} className={resource === 'categories' && row.parent_id ? 'admin-child-category' : ''}><span className="admin-list-mark">{resource === 'guides' ? <BookOpen size={19} /> : resource === 'care-actions' ? <ListChecks size={19} /> : resource === 'categories' ? <Layers3 size={19} /> : <Sprout size={19} />}</span><div className="admin-list-copy"><strong>{row.name||row.title}</strong><span>{resource === 'species' ? `${categories.find(item => item.id === row.category_id)?.name || 'Kategori belum tersedia'} · ${row.slug}` : resource === 'guides' ? `${species.find(item => item.id === row.species_id)?.name || 'Jenis belum tersedia'} · ${row.guide_type}` : resource === 'categories' ? `${row.parent_id ? `Anak dari ${categories.find(item => item.id === row.parent_id)?.name || 'kategori lain'}` : 'Kategori utama'} · ${row.slug}` : row.code || row.description || ''}</span></div><span className={`admin-badge admin-badge--${row.status || (row.is_active ? 'active' : 'inactive')}`}>{statusOptions.find(([key]) => key === row.status)?.[1] || (row.is_active ? 'Aktif' : 'Nonaktif')}</span><button type="button" onClick={()=>void open(row)}>Edit<span className="sr-only"> {row.name||row.title}</span></button></article>)}</div>{!loading && !filteredRows.length && <p className="admin-empty">{rows.length ? 'Tidak ada data yang cocok dengan pencarian atau filter.' : 'Belum ada data. Gunakan tombol Tambah untuk membuat entri pertama.'}</p>}
    </>}
  </>;
}

function SpeciesExtras({id,detail,onChanged}:{id:string;detail:Row;onChanged:()=>Promise<void>}) {
  const [actions,setActions]=useState<Row[]>([]),[assigned,setAssigned]=useState<Row[]>(detail.actions || []),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [preview,setPreview]=useState('');
  useEffect(()=>{api('/care-actions').then(setActions).catch(err=>setError(err.message));},[]);
  useEffect(()=>setAssigned([1,2,3].map(i => detail.actions?.find((a:Row) => a.slot_key===`action${i}`) || {})),[detail]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const update=(index:number,changes:Row)=>setAssigned(previous=>{const copy=[...previous];copy[index]={...copy[index],...changes};return copy;});
  return <><h2>Ilustrasi jenis budidaya</h2><div className="admin-media">{detail.media?.map((m:Row)=><figure key={m.id}><img width={104} height={104} src={m.storage_path} alt={m.alt_text||''}/><figcaption>{m.state_key}{m.alt_text && <small>{m.alt_text}</small>}</figcaption></figure>)}</div>
    <form onSubmit={async event=>{event.preventDefault();setBusy(true);setError('');const form=event.currentTarget;const body=new FormData(form);body.set('species_id',id);try{await api('/media','POST',body);await onChanged();setMessage('Ilustrasi tersimpan.');setPreview('');form.reset();}catch(err){setError((err as Error).message);}finally{setBusy(false);}}}>
      <label>Keadaan visual<input name="state_key" defaultValue="normal" required pattern="[a-z][a-z0-9_-]{0,49}" maxLength={50}/><small>normal, wilted, sick, atau keadaan tambahan</small></label><label>Teks alternatif<input name="alt_text" maxLength={255}/></label><label>Gambar (maksimal 5 MB)<input name="image" type="file" accept="image/png,image/jpeg,image/webp" required onChange={event => { const file=event.target.files?.[0]; setPreview(file ? URL.createObjectURL(file) : ''); }} /></label>{preview && <figure className="admin-upload-preview"><img src={preview} alt="Pratinjau ilustrasi yang dipilih" /><figcaption>Pratinjau sebelum diunggah</figcaption></figure>}<button disabled={busy}>{busy ? 'Mengunggah…' : 'Unggah ilustrasi'}</button>
    </form>
    <PetAnimationMetadata slug={detail.slug} source={detail.media?.find((m:Row) => m.state_key==='normal')?.storage_path} />
    <h2>Tindakan perawatan</h2><p>Atur paling banyak tiga tindakan. Efek menambah indikator lokal dari 0 sampai 100.</p>
    <form onSubmit={async event=>{event.preventDefault();setBusy(true);setError('');try{await api(`/species/${id}/care-actions`,'PUT',assigned.map((a,index)=>({care_action_id:a.care_action_id,slot_key:`action${index+1}`,description:a.description||null,effect_config_json:a.effect_config_json||{},sort_order:index+1})).filter(a=>a.care_action_id));await onChanged();setMessage('Tindakan tersimpan.');}catch(err){setError((err as Error).message);}finally{setBusy(false);}}}>
      {[0,1,2].map(index=><fieldset key={index}><legend>Tindakan {index+1}</legend><label>Tindakan<select value={assigned[index]?.care_action_id||''} onChange={e=>update(index,{care_action_id:e.target.value})}><option value="">Tidak digunakan</option>{actions.filter(a=>a.is_active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Petunjuk khusus<input value={assigned[index]?.description||''} maxLength={255} onChange={e=>update(index,{description:e.target.value})}/></label><div className="admin-effects">{['stat1','stat2','stat3'].map((stat,i)=><label key={stat}>{['Nutrisi / pakan','Air / kandang','Senang'][i]}<input type="number" min={0} max={100} value={assigned[index]?.effect_config_json?.[stat]||0} onChange={e=>update(index,{effect_config_json:{...assigned[index]?.effect_config_json,[stat]:Number(e.target.value)}})}/></label>)}</div></fieldset>)}
      <button disabled={busy}>Simpan tindakan</button>
    </form><ErrorNote text={error}/>{message&&<p className="admin-success" role="status">{message}</p>}
  </>;
}

function Settings() {
  const [data,setData]=useState<Row>({app_name:'Dewi Sri',welcome_message:''}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{api('/settings').then(value=>setData(previous=>({...previous,...value}))).catch(err=>setError(err.message));},[]);
  return <><h1>Pengaturan aplikasi</h1><p>Pengaturan tampilan publik dan status integrasi Tanya Tani.</p><form onSubmit={async event=>{event.preventDefault();setBusy(true);try{await api('/settings','PATCH',data);setMessage('Pengaturan tersimpan.');setError('');}catch(err){setError((err as Error).message);}finally{setBusy(false);}}}>
    <label>Nama aplikasi<input value={data.app_name} required maxLength={100} onChange={e=>setData({...data,app_name:e.target.value})}/></label><label>Pesan sambutan<textarea value={data.welcome_message} maxLength={500} onChange={e=>setData({...data,welcome_message:e.target.value})}/></label><button className="primary" disabled={busy}>Simpan pengaturan</button><ErrorNote text={error}/>{message&&<p className="admin-success" role="status">{message}</p>}
  </form><AIDiagnostics/><ScheduleReadiness/></>;
}
