import {useEffect, useRef, useState} from 'react';
import {Bell, Bird, BookOpen, Check, ChevronRight, CircleCheck, CircleHelp, Clock3, Fish, History, NotebookPen, Plus, Sprout, Trophy, Users, Volume2, VolumeX} from 'lucide-react';
import type {ActiveScreen, PetType, UserProfile} from '../../types/index.ts';
import type {Cultivation, InstanceSchedule} from '../../api/memberTypes.ts';
import type {CareOccurrence,CareOutcome} from '../../api/careConditionTypes.ts';
import {primePetAudio} from '../../utils/audioEffects.ts';
import {Brand} from '../../components/ui/Brand.tsx';
import {HomeActionIcon} from '../../components/garden/HomeActionIcon.tsx';
import {DynamicSky, HabitatBackground, useDeviceEnvironment} from '../environment/index.ts';
import {useWeather} from '../weather/WeatherProvider.tsx';
import {PET_CATEGORIES, PetVisual} from './PetVisual.tsx';
import {InstanceScheduleItems,scheduleDone} from './PetSchedules.tsx';
import {WeatherDialog} from '../weather/WeatherDialog.tsx';
import {WeatherSummary} from '../weather/WeatherSummary.tsx';
import {canAnimateOwnedPet} from './careAnimation.ts';
import type {PetAnimationEvent, PetAnimationStatus} from './animation/types.ts';
import {PetExpressionBubble} from './expressions/PetExpressionBubble.tsx';
import {petConditionLabel} from './expressions/expressionRegistry.ts';
import {usePetExpressions} from './expressions/usePetExpressions.ts';
import {conditionLabels,homeOccurrences,todayOccurrences} from './condition/presentation.ts';
import {OccurrenceList} from './condition/OccurrenceList.tsx';
import {useTutorialScene} from '../tutorial/tutorialScene.ts';
import type {ReactNode} from 'react';

const categoryOrder: PetType[] = ['tunas', 'koki', 'kuning'];
const icons = {tunas: Sprout, koki: Fish, kuning: Bird};

function HabitatPet({pet, category, sound, obscured, animationPaused, careSuccessId,careOutcome}: {
  pet: Cultivation;
  category: PetType;
  sound: boolean;
  obscured: boolean;
  animationPaused: boolean;
  careSuccessId?: string;
  careOutcome?:CareOutcome;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const [event, setEvent] = useState<PetAnimationEvent>();
  const [status, setStatus] = useState<PetAnimationStatus>('loading');
  const [visible, setVisible] = useState(document.visibilityState !== 'hidden');
  const [onscreen, setOnscreen] = useState(true);
  const animated = canAnimateOwnedPet(pet);
  const active = !obscured && !animationPaused && visible && onscreen;
  const {expression,emoji,interact} = usePetExpressions({
    speciesSlug: pet.species.slug,
    category,
    visualState: pet.visualState,
    reasons:pet.condition?.reasons,
    authoritativeStatus:pet.condition?.status,
  }, active, careSuccessId,careOutcome);

  useEffect(() => {
    const updateVisibility = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', updateVisibility);
    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(entries => {
      setOnscreen(entries.some(entry => entry.isIntersecting));
    });
    if (surface.current) observer?.observe(surface.current);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);

  useEffect(() => {
    if (!active) setEvent(undefined);
  }, [active]);

  useEffect(() => {
    if (!event) return;
    const timer = setTimeout(() => setEvent(undefined), 2000);
    return () => clearTimeout(timer);
  }, [event]);

  const petDirectly = () => {
    if (event || !active || !interact('petting')) return;
    if (animated && status === 'ready') {
      primePetAudio(sound);
      setEvent({id: crypto.randomUUID(), clip: 'petting', priority: 1});
    }
  };

  return <div ref={surface} className="gh-pet-scene">
    <HabitatBackground type={category}/>
    <PetExpressionBubble ref={bubble} expression={expression} emoji={emoji} category={category} speciesSlug={pet.species.slug}/>
    <button type="button" className="gh-subject" data-tour="home.pet-interaction"
      aria-label={`Elus ${pet.nickname}`} aria-disabled={!active || !!event} onClick={petDirectly}>
      <PetVisual pet={pet} animated={animated} paused={!active} sound={sound} event={event} onStatus={setStatus} expressionRef={bubble}/>
    </button>
    <span className="gh-pet-feedback" role="status">{event ? `${pet.nickname} dielus.` : ''}</span>
  </div>;
}

interface PetsHomeProps {
  pet?: Cultivation;
  pets: Cultivation[];
  type: PetType;
  ready: boolean;
  profile: UserProfile;
  now: {date: string; time: string};
  schedules: InstanceSchedule[];
  agenda?:CareOccurrence[];
  conditionStatus?:'absent'|'incompatible'|'ready';
  stale?:boolean;
  onOpenOccurrence:(item:CareOccurrence)=>void;
  unreadCount:number;
  onNotifications:()=>void;
  totalCareCount: number;
  totalPoints: number;
  streakDays: number;
  dailyClaimed: boolean;
  obscured: boolean;
  animationPaused?: boolean;
  careSuccessId?: string;
  careOutcome?:CareOutcome;
  onSelectCategory: (type: PetType) => void;
  onPick: () => void;
  onAdd: () => void;
  onDetail: () => void;
  onCare: () => void;
  onBulk: () => void;
  onPhoto: () => void;
  onComplete: (entry: InstanceSchedule) => Promise<unknown>;
  onNavigate: (screen: ActiveScreen) => void;
  onSound: () => void;
  onReward: () => void;
  onTutorial: (element: HTMLElement) => void;
  onCultivationTutorial: () => void;
  tutorialInvitation?: ReactNode;
}

export function PetsHome({pet, pets, type, ready, profile, now, schedules,agenda,conditionStatus,stale,onOpenOccurrence,unreadCount,onNotifications,totalCareCount, totalPoints, streakDays,
  dailyClaimed, obscured, animationPaused = false, careSuccessId,careOutcome,onSelectCategory, onPick, onAdd, onDetail,
  onCare, onBulk, onPhoto, onComplete, onNavigate, onSound, onReward,onTutorial,onCultivationTutorial,tutorialInvitation}: PetsHomeProps) {
  const [weather, setWeather] = useState(false);
  const scene = useTutorialScene();
  const weatherOpen = weather || scene?.panel === 'weather' || scene?.panel === 'location';
  const {snapshot, skyMode, result} = useWeather();
  const environment = useDeviceEnvironment(skyMode === 'garden' && result?.status === 'ready' ? snapshot : undefined);
  const entries = schedules.filter(schedule => (schedule.effective??schedule.enabled) && (schedule.eligibleToday??true) && schedule.rule?.taskKind!=='check');
  const pending = entries.filter(schedule => !scheduleDone(schedule,now.date));
  const dated=todayOccurrences(agenda??[]);
  const todayComplete=dated.filter(item=>item.state==='completed').length;
  const upcoming=homeOccurrences(dated);
  const activePets = pets.filter(candidate => candidate.status === 'active');
  const categories = categoryOrder.filter(category => activePets.some(candidate => candidate.species.type === category));
  const categoryPets = activePets.filter(candidate => candidate.species.type === type);
  const bulkAvailable = ready && activePets.some(candidate => candidate.ownershipConfirmed && candidate.species.careActions.length);
  const firstName = profile.name?.trim().split(/\s+/)[0];
  const authoritative=pet?.condition;
  const condition=authoritative?conditionLabels[authoritative.status]:conditionStatus==='ready'?conditionLabels.unknown:petConditionLabel(pet?.visualState);
  const reason=authoritative?.reasons[0]?.message;
  const otherReasons=(authoritative?.reasons.length??0)-1;
  const ConditionIcon=condition==='Terawat'?CircleCheck:authoritative?.status==='due'?Clock3:CircleHelp;

  return <main className="garden-home-v2 app-content pet-home" data-sky-phase={environment.sky.phase} data-text-size={profile.textSize}>
    <DynamicSky phase={environment.sky.phase} weather={environment.sky.weather} paused={obscured || weatherOpen || !environment.visible}/>
    <header className="gh-masthead" data-tour="home.header">
      <div className="gh-header">
        <Brand/>
        <div className="gh-header-actions">
          <div data-tour="home.notifications">
            <button type="button" className="gh-schedule-bell" data-tour="notifications.bell"
              aria-label={unreadCount?`Buka notifikasi, ${unreadCount} pengingat aktif belum dibaca`:'Buka notifikasi'} onClick={onNotifications}>
              <Bell size={21} aria-hidden="true"/>{unreadCount>0&&<span>{unreadCount>99?'99+':unreadCount}</span>}
            </button>
          </div>
          <button type="button" className="icon-button gh-sound" data-tour="home.sound"
            aria-label={profile.soundEnabled ? 'Matikan suara' : 'Aktifkan suara'} aria-pressed={profile.soundEnabled} onClick={onSound}>
            {profile.soundEnabled ? <Volume2 size={19}/> : <VolumeX size={19}/>}
          </button>
          <button type="button" className="icon-button gh-profile" data-tour="home.profile" aria-label="Buka profil" onClick={() => onNavigate('pengaturan')}>
            <img src={profile.avatarUrl} alt="" width={44} height={44}/>
          </button>
        </div>
      </div>
      <div className="gh-greeting">
        <div>
          <p>{environment.greeting}{firstName ? `, ${firstName}` : ''}.</p>
          <h1>{environment.dateLabel}</h1>
        </div>
        <button type="button" className="tutorial-launcher" data-tour="home.tutorial" aria-label="Panduan Aplikasi" onClick={event=>onTutorial(event.currentTarget)}>
          <CircleHelp size={18} aria-hidden="true"/>Panduan
        </button>
      </div>
    </header>
    {tutorialInvitation}
    <div className="gh-columns">
      <div className="gh-primary">
        <section className="gh-garden" aria-label="Tanaman dan ternak Anda">
          {categories.length > 1 && <div className="gh-categories" data-tour="home.category-navigation" role="group" aria-label="Kategori Pet"
            style={{gridTemplateColumns: `repeat(${categories.length}, minmax(0, 1fr))`}}>
            {categories.map(category => {
              const Icon = icons[category];
              return <button type="button" key={category} aria-pressed={type === category} className={type === category ? 'is-active' : ''}
                onClick={() => onSelectCategory(category)}><Icon size={19}/><span>{PET_CATEGORIES[category]}</span></button>;
            })}
          </div>}
          <div className={`gh-habitat gh-habitat--${type}`} data-tour={pet ? 'home.focused-pet' : undefined}>
            {!ready ? <div className="pet-habitat-empty" data-tour="home.pet-unavailable"><Sprout size={48}/><h2>Pet sedang disiapkan</h2><p>Hubungi pengelola untuk mengaktifkan pengelolaan Pet. Tanya Tani tetap bisa digunakan.</p></div> : pet ? <>
              <div className="gh-habitat-heading">
                <div><h2>{pet.nickname}</h2></div>
                {categoryPets.length > 1 && <button type="button" data-tour="home.select-pet" onClick={onPick}>Pilih Pet <ChevronRight size={16}/></button>}
              </div>
              <HabitatPet key={pet.id} pet={pet} category={type} sound={profile.soundEnabled} obscured={obscured || weatherOpen}
                animationPaused={animationPaused} careSuccessId={careSuccessId} careOutcome={careOutcome}/>
              <button type="button" className="gh-pet-information" data-tour="home.pet-information" aria-label={`Lihat detail ${pet.nickname}`} onClick={onDetail}>
                <ConditionIcon size={23} aria-hidden="true"/>
                <span data-tour={conditionStatus==='ready'?'home.pet-condition':undefined}><strong>{condition}</strong>
                  <small data-tour={reason?'home.condition-reason':undefined}>
                    {reason??(pet.ownershipConfirmed?(authoritative?.status==='unknown'?'Atur jadwal perawatan':authoritative?.status==='up-to-date'?'Rutinitas saat ini sudah tercatat':'Informasi Pet'):'Perlu konfirmasi kepemilikan')}
                    {otherReasons>0&&` · ${otherReasons} lainnya`}
                  </small>
                  {stale&&<small>Catatan terakhir · Menunggu sambungan</small>}
                </span>
                <ChevronRight size={20} aria-hidden="true"/>
              </button>
            </> : <div className="pet-habitat-empty"><Sprout size={48}/><h2>Belum ada Pet</h2><p>Tambahkan tanaman atau hewan yang Anda rawat.</p><button type="button" className="app-button" data-tour="home.add-pet-empty-state" onClick={onAdd}><Plus size={18}/>Tambah Pet</button></div>}
          </div>
          <div className="pet-home-links">
            <button type="button" data-tour="home.my-pets" onClick={() => onNavigate('pet_saya')}><Sprout size={20}/><span><strong>Pet Saya</strong><small>{activePets.length} Pet aktif</small></span><ChevronRight size={18}/></button>
            <button type="button" data-tour="home.bulk-care" aria-label="Rawat Bersama" onClick={onBulk} disabled={!bulkAvailable}><Users size={21}/><span><strong>Rawat Bersama</strong><small>{bulkAvailable ? 'Pilih Pet sejenis' : 'Perlu Pet terkonfirmasi'}</small></span></button>
          </div>
        </section>
        <section className="gh-main-actions" aria-label="Kegiatan utama">
          <button type="button" data-tour="home.care" aria-label="Rawat" disabled={!ready || !pet || !pet.ownershipConfirmed} onClick={onCare}><span className="gh-action-art"><HomeActionIcon action="care"/></span><strong>Rawat</strong><span>Catat kegiatan</span></button>
          <button type="button" data-tour="home.photo-condition" aria-label="Foto kondisi" onClick={onPhoto}><span className="gh-action-art"><HomeActionIcon action="photo"/></span><strong>Foto kondisi</strong><span>Tanya Tani AI</span></button>
          <button type="button" data-tour="home.schedule" onClick={() => onNavigate('jadwal')}><span className="gh-action-art"><HomeActionIcon action="schedule"/></span><strong>Jadwal</strong><span>Rutinitas harian</span></button>
        </section>
      </div>
      <div className="gh-support">
        <section className="gh-today" data-tour="home.today-agenda" aria-labelledby="today-heading">
          <div className="section-title"><h2 id="today-heading">Jadwal hari ini</h2>{(agenda?upcoming.length:entries.length)>0&&<button type="button" className="text-button" onClick={() => onNavigate('jadwal')}>Lihat semua <ChevronRight size={16}/></button>}</div>
          {agenda?<><p className={dated.length?'gh-today-count':'gh-today-empty'}>{dated.length?
            `${todayComplete} dari ${dated.length} kegiatan selesai hari ini`:'Belum ada kegiatan terjadwal hari ini.'}</p>
            {upcoming.length>0&&<OccurrenceList items={upcoming} onOpen={onOpenOccurrence} compact/>}</>:
            entries.length ? <><p className="gh-today-count">{entries.length - pending.length} dari {entries.length} perawatan langsung selesai</p><InstanceScheduleItems entries={[...pending, ...entries.filter(schedule=>scheduleDone(schedule,now.date))].slice(0, 2)} today={now.date}
              onComplete={conditionStatus==='incompatible'?undefined:onComplete}/></> : <div className="gh-today-empty"><p>Belum ada perawatan langsung untuk dicatat hari ini.</p><button type="button" className="text-button" onClick={() => onNavigate('jadwal')}>Buka jadwal <ChevronRight size={16}/></button></div>}
          {conditionStatus==='absent'&&<p className="pet-help">Penilaian berbasis jadwal menunggu pembaruan database.</p>}
          {conditionStatus==='incompatible'&&<p className="status-note status-note--warning">Jadwal kegiatan belum tersedia.</p>}
        </section>
        <section className="gh-more" aria-labelledby="more-heading">
          <h2 id="more-heading">Panduan & catatan</h2>
          <div className="gh-feature-grid">
            <button type="button" data-tour="home.cultivation-guide" onClick={onCultivationTutorial}><BookOpen size={23}/><span>Tutorial Budidaya</span><ChevronRight size={17}/></button>
            <button type="button" data-tour="home.care-journal" onClick={() => onNavigate('jurnal')}><NotebookPen size={23}/><span>Jurnal perawatan</span><ChevronRight size={17}/></button>
            <button type="button" data-tour="home.consultation-history" onClick={() => onNavigate('chat_history')}><History size={23}/><span>Riwayat konsultasi</span><ChevronRight size={17}/></button>
            <WeatherSummary onOpen={() => setWeather(true)}/>
          </div>
        </section>
        <section className="gh-journey" aria-label="Perjalanan tani">
          <button type="button" className="gh-journey-link" data-tour="home.farm-journey" onClick={() => onNavigate('rank_petani')}><span className="gh-journey-icon"><Trophy size={22}/></span><span><strong>Perjalanan tani</strong><small>{totalCareCount} kegiatan · {totalPoints} poin{streakDays ? ` · ${streakDays} hari rutin` : ''}</small></span><ChevronRight size={18}/></button>
          <button type="button" className={`gh-checkin ${dailyClaimed ? 'is-done' : ''}`} disabled={dailyClaimed} onClick={onReward}>{dailyClaimed ? <><Check size={17}/>Kunjungan hari ini tercatat</> : <>Catat kunjungan hari ini <span>+5 poin</span></>}</button>
        </section>
      </div>
    </div>
    {weatherOpen && <WeatherDialog petType={pet?.species.type ?? undefined} textSize={profile.textSize} onClose={() => setWeather(false)}/>}
  </main>;
}
