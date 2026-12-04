import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {Check} from 'lucide-react';
import type {ActiveScreen,ChatConversation,PetType,UserProfile} from '../../types/index.ts';
import type {Cultivation,InstanceSchedule,JournalPage,MemberBootstrap,MemberCarePlan} from '../../api/memberTypes.ts';
import type {CareOccurrence,CareOutcome} from '../../api/careConditionTypes.ts';
import type {CareSlot} from '../../data/care.ts';
import {getCareOccurrences,memberApi,uploadDataImage} from '../../api/memberApi.ts';
import type {MemberNotification,NotificationSummary} from '../../api/notificationTypes.ts';
import {useJakartaClock} from '../../hooks/useJakartaClock.ts';
import {getRankInfo} from '../../utils/petRules.ts';
import {normalizeConversations} from '../../utils/chatStorage.ts';
import {primePetAudio,setAudioEnabled} from '../../utils/audioEffects.ts';
import {ChatAIScreen} from '../../components/ChatAIScreen.tsx';
import {RiwayatChatScreen} from '../../components/RiwayatChatScreen.tsx';
import {PengaturanScreen} from '../../components/PengaturanScreen.tsx';
import {RankPetaniScreen} from '../../components/RankPetaniScreen.tsx';
import {EditProfileScreen} from '../../components/EditProfileScreen.tsx';
import {BottomNavBar} from '../../components/BottomNavBar.tsx';
import {PetsHome} from './PetsHome.tsx';
import {PetLibrary,PetDetail} from './PetLibrary.tsx';
import {PetForm,PetPicker,PetArchive,PetDialogFrame,type PetMutation} from './PetDialogs.tsx';
import {IndividualCare,BulkCare} from './PetCare.tsx';
import {PetSchedules} from './PetSchedules.tsx';
import {fetchPetPlan,PetCarePlan} from './PetCarePlan.tsx';
import {PetJournal} from './PetJournal.tsx';
import {canAnimateOwnedPet,createCareReactionTracker,type CareReaction} from './careAnimation.ts';
import {PetPreview} from './PetPlayback.tsx';
import {petDescription} from './PetVisual.tsx';
import {resolveFocusedPet} from './focusedPet.ts';
import {OccurrenceDialog} from './condition/OccurrenceDialog.tsx';
import {useConditionRefresh} from './condition/useConditionRefresh.ts';
import {NotificationInbox} from './notifications/NotificationInbox.tsx';
import {NotificationLinkDialog} from './notifications/NotificationLinkDialog.tsx';
import {isAppUpdateBlocked} from '../../pwa/updateSafety.ts';
import {AppEnvironmentNotices,usePwa} from '../pwa/PwaProvider.tsx';
import {TutorialGuide} from '../tutorial/TutorialGuide.tsx';
import {TutorialSceneContext, type TutorialScene} from '../tutorial/tutorialScene.ts';
import {useWeather} from '../weather/WeatherProvider.tsx';
import type {CultivationLocation} from '../cultivation-tutorial/MemberCultivation.tsx';
import '../care-planning/care-planning.css';
import './condition/condition.css';
import './agenda/agenda.css';

const MemberCultivation = lazy(() => import('../cultivation-tutorial/MemberCultivation.tsx').then(module => ({default:module.MemberCultivation})));
const screens:ActiveScreen[]=['beranda','pet_saya','jadwal','jurnal','chat_ai','chat_history','pengaturan','rank_petani','edit_profile','tutorial_budidaya'];
const emptyAgenda:CareOccurrence[]=[];
const requestedScreen=():ActiveScreen=>{const s=new URLSearchParams(location.search).get('screen') as ActiveScreen;return screens.includes(s)?s:'beranda';};
const cultivationLocation=():CultivationLocation=>{
  const query=new URLSearchParams(location.search);
  return {slug:query.get('species')??'',step:query.get('step')??''};
};
type Panel={kind:'pick'|'bulk'|'notifications'}|{kind:'add';species?:string}|{kind:'detail'|'edit'|'archive'|'care';id:string}
  |{kind:'plan';id:string;initial?:MemberCarePlan;fromDetail?:boolean}
  |{kind:'occurrence';id:string;item:CareOccurrence;fromDetail?:boolean}
  |{kind:'care-reaction';reaction:CareReaction}|null;

export function MemberGarden({memberId,onLogout,connectionProblem,notificationIntent,onNotificationOpened}:{
  memberId:string;onLogout:()=>void;connectionProblem?:string;notificationIntent?:string|null;onNotificationOpened?:(id:string)=>void;
}){
  const weather=useWeather();
  const {online}=usePwa();
  const [data,setData]=useState<MemberBootstrap|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[toast,setToast]=useState('');
  const [normalScreen,setActiveScreen]=useState<ActiveScreen>(requestedScreen),[normalPanel,setPanel]=useState<Panel>(null),[schedulePet,setSchedulePet]=useState<string|undefined>(),[journalPet,setJournalPet]=useState<string|undefined>();
  const [lessonLocation,setLessonLocation]=useState(cultivationLocation);
  const [tutorial,setTutorial]=useState<{scene:TutorialScene;panel:Panel} | null>(null);
  const [linkedNotification,setLinkedNotification]=useState<string>();
  const tutorialActive=useRef(false);
  const activeScreen=tutorial?.scene.screen??normalScreen;
  const panel=tutorial?tutorial.panel:normalPanel;
  const [newSchedule,setNewSchedule]=useState<{petId:string;slot?:CareSlot;revision:number}>();
  const [scheduleDate,setScheduleDate]=useState<string>();
  const [inspectionRevision,setInspectionRevision]=useState(0);
  const [conversations,setConversations]=useState<ChatConversation[]>([]),[activeConversationId,setActiveConversationId]=useState<string|null>(null),[photoHelpRequested,setPhotoHelpRequested]=useState(false),[chatHasMore,setChatHasMore]=useState(false),[chatContext,setChatContext]=useState<Cultivation|undefined>();
  const [lessonQuestion,setLessonQuestion]=useState<{id:string;slug:string;question:string}>();
  const [takeReaction]=useState(createCareReactionTracker);
  const [pausedPets,setPausedPets]=useState<Record<string,boolean>>({});
  const [careFeedback,setCareFeedback]=useState<{id:string;petIds:string[];createdAt:number;outcome:CareOutcome}>();
  const badgeCount=online&&data?.notificationSummary?.status==='ready'?data.notificationSummary.unreadCount:0;
  useEffect(()=>{
    if(badgeCount>0)void navigator.setAppBadge?.(badgeCount).catch(()=>{});
    else void navigator.clearAppBadge?.().catch(()=>{});
  },[badgeCount]);
  useEffect(()=>()=>{void navigator.clearAppBadge?.().catch(()=>{});},[]);
  const lock=useRef(false),alive=useRef(true),dataRevision=useRef(0),scheduleRequests=useRef(new Map<string,string>()),screenRevision=useRef(0),now=useJakartaClock();
  const load=useCallback(async(keepJournal=false)=>{
    const revision=++dataRevision.current;
    const value=await memberApi<MemberBootstrap>('/member/bootstrap');
    if(alive.current&&revision===dataRevision.current)setData(previous=>keepJournal&&previous?{
      ...value,careRecords:previous.careRecords,journalTotal:previous.journalTotal,journalHasMore:previous.journalHasMore,
    }:value);
  },[]);
  const refreshConditions=useCallback(()=>load(true),[load]);
  const conditionStale=useConditionRefresh(!!data?.conditionEngineReady,data?.evaluatedAt,data?.nextEvaluationAt,refreshConditions,busy);
  useEffect(()=>{alive.current=true;void load().catch(e=>setError(e.message));return()=>{alive.current=false;};},[load]);
  useEffect(()=>{
    const reconnect=()=>{void load(true).then(()=>setError('')).catch(problem=>setError(problem.message));};
    window.addEventListener('online',reconnect);
    return ()=>window.removeEventListener('online',reconnect);
  },[load]);
  const openLinkedNotification=useCallback((id:string)=>{
    setLinkedNotification(id);
    onNotificationOpened?.(id);
  },[onNotificationOpened]);
  useEffect(()=>{
    if(data&&notificationIntent&&!normalPanel&&!linkedNotification&&!tutorial&&!isAppUpdateBlocked())openLinkedNotification(notificationIntent);
  },[data,notificationIntent,normalPanel,linkedNotification,tutorial,openLinkedNotification]);
  const navigate=useCallback((screen:ActiveScreen,slug='')=>{
    if(tutorialActive.current)return;
    screenRevision.current++;setPanel(null);setCareFeedback(undefined);setNewSchedule(undefined);setScheduleDate(undefined);
    if(screen==='beranda'){setSchedulePet(undefined);setJournalPet(undefined);}
    const query=new URLSearchParams({screen});
    if(screen==='tutorial_budidaya'){
      if(slug)query.set('species',slug);
      setLessonLocation({slug,step:''});
    }
    setActiveScreen(screen);
    history.pushState({},'',`/?${query}`);
    if(screen==='tutorial_budidaya')window.scrollTo({top:0,behavior:'instant'});
  },[]);
  const setLessonStep=(step:string)=>{
    const url=new URL(location.href);
    if(step)url.searchParams.set('step',step);else url.searchParams.delete('step');
    history.replaceState(history.state,'',url);
    setLessonLocation(cultivationLocation());
  };
  useEffect(()=>{const f=()=>{screenRevision.current++;setPanel(null);setCareFeedback(undefined);setActiveScreen(requestedScreen());setLessonLocation(cultivationLocation());};window.addEventListener('popstate',f);return()=>window.removeEventListener('popstate',f);},[]);
  useEffect(()=>{document.title=activeScreen==='tutorial_budidaya'?'Dewi Sri · Tutorial Budidaya':`Dewi Sri · ${activeScreen.replaceAll('_',' ')}`;if(!tutorialActive.current)window.scrollTo({top:0,behavior:'instant'});},[activeScreen]);
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t);},[toast]);
  useEffect(()=>{if(!data)return;document.documentElement.style.fontSize=data.profile.textSize==='large'?'18px':data.profile.textSize==='small'?'15px':'16px';setAudioEnabled(data.profile.soundEnabled);return()=>{document.documentElement.style.fontSize='16px';setAudioEnabled(false);};},[data?.profile.textSize,data?.profile.soundEnabled]);
  const mutation=async(action:()=>Promise<any>,message='Perubahan tersimpan.')=>{
    if(tutorialActive.current)throw new Error('Selesaikan atau tutup panduan sebelum menyimpan perubahan.');
    if(lock.current)throw new Error('Tunggu hingga penyimpanan selesai.');lock.current=true;dataRevision.current++;setBusy(true);setError('');
    const revision=screenRevision.current;
    try {
      const value=await action();
      if(!alive.current)throw new Error('Sesi berubah.');
      if(value?.cultivations){dataRevision.current++;setData(value);}else await load();
      if(revision===screenRevision.current&&value?.careResult?.updatedCultivationIds.length&&!value.careResult.alreadyCompleted) {
        const outcome=value.careResult.results?.[0]?.outcome??'care-performed';
        setCareFeedback({id:crypto.randomUUID(),petIds:value.careResult.updatedCultivationIds,createdAt:Date.now(),outcome});
      }
      setToast(message);
      return value;
    }
    catch(e){if(alive.current)setError((e as Error).message);throw e;}finally{lock.current=false;if(alive.current)setBusy(false);}
  };
  const mutate:PetMutation=async(path,method,body,message)=>{
    const result=await mutation(()=>memberApi(`/member${path}`,method,body),message);
    if(path.endsWith('/resolve-concern'))setInspectionRevision(revision=>revision+1);
    return result;
  };
  const run=(action:()=>Promise<unknown>)=>{void action().catch(()=>{});};
  const refreshChats=useCallback(async()=>{const list=await memberApi('/member/chat/conversations');if(alive.current){setConversations(normalizeConversations(list.map((c:any)=>({...c,snippet:c.snippet||''}))));setChatHasMore(list.length===20);}},[]);
  useEffect(()=>{if(data)void refreshChats().catch(e=>setError(e.message));},[!!data,refreshChats]);
  const onConversationChange=useCallback((c:ChatConversation)=>{const normalized=normalizeConversations([c])[0]||c;setConversations(prev=>[normalized,...prev.filter(p=>p.id!==c.id)]);setActiveConversationId(c.id);},[]);
  const acknowledgePhotoPrompt=useCallback(()=>setPhotoHelpRequested(false),[]);
  const updateProfile=async(updated:Partial<UserProfile>)=>mutation(async()=>{
    if(updated.avatarUrl?.startsWith('data:'))await uploadDataImage(updated.avatarUrl,'/member/profile/avatar');
    if(updated.name)await memberApi('/member/profile','PATCH',{name:updated.name});
    const prefs=Object.fromEntries(Object.entries(updated).filter(([key])=>['region','careFocus','textSize','soundEnabled','reminderEnabled','language','cultivationTimezone','cultivationTimezoneSource'].includes(key)));
    if(Object.keys(prefs).length)await memberApi('/member/preferences','PATCH',prefs);
  });
  if(!data)return <main className="member-load"><p role={error?'alert':'status'}>{error||'Memuat kebun Anda…'}</p>{error&&<button className="app-button" onClick={()=>{setError('');void load().catch(e=>setError(e.message));}}>Coba lagi</button>}</main>;
  const pets=data.cultivations,{type,pet}=resolveFocusedPet(pets,data.activePetType,data.selectedCultivations),modalPet=panel&&'id'in panel?pets.find(p=>p.id===panel.id):undefined;
  const activePets=pets.filter(item=>item.status==='active');
  const usableCare=(item:Cultivation)=>item.ownershipConfirmed&&item.species.careActions.length>0;
  const carePet=pet&&usableCare(pet)?pet:activePets.find(usableCare);
  const planPet=pet?.ownershipConfirmed?pet:activePets.find(item=>item.ownershipConfirmed);
  const scheduleEditorReady=!!carePet&&data.multiPetReady&&data.conditionEngineStatus!=='incompatible';
  const availability={hasPet:!!pet,hasCare:!!carePet,hasBulk:!!data.multiPetReady&&!!carePet,hasPlan:!!data.carePlanningReady&&!!planPet,
    multiCategory:new Set(activePets.map(item=>item.species.type)).size>1,multiPet:activePets.filter(item=>item.species.type===type).length>1,
    agendaReady:!!data.conditionEngineReady&&!!data.multiPetReady,conditionReady:!!data.conditionEngineReady,scheduleEditorReady,
    planningReady:!!data.carePlanningReady,petManagementReady:!!data.multiPetReady,
    hasArchivedPet:pets.some(item=>item.status==='archived')};
  const setTutorialScene=(scene:TutorialScene|null):boolean=>{
    tutorialActive.current=!!scene;
    if(!scene){setTutorial(null);return false;}
    let demonstration:Panel=null;
    let localDialog=false;
    switch(scene.panel){
      case 'add': case 'add-group': if(data.multiPetReady)demonstration={kind:'add'};break;
      case 'detail': {
        const target=scene.screen==='pet_saya'?activePets[0]:scene.stepId==='plan.open'?planPet:pet;
        if(target)demonstration={kind:'detail',id:target.id};
        break;
      }
      case 'edit-pet': if(activePets[0])demonstration={kind:'edit',id:activePets[0].id};break;
      case 'archive-pet': if(activePets[0])demonstration={kind:'archive',id:activePets[0].id};break;
      case 'archived-pet': {
        const target=pets.find(item=>item.status==='archived');
        if(target)demonstration={kind:'detail',id:target.id};
        break;
      }
      case 'care': case 'care-confirmation': if(carePet)demonstration={kind:'care',id:carePet.id};break;
      case 'bulk': if(availability.hasBulk)demonstration={kind:'bulk'};break;
      case 'plan': if(data.carePlanningReady&&planPet)demonstration={kind:'plan',id:planPet.id};break;
      case 'notifications': demonstration={kind:'notifications'};break;
      case 'calendar': localDialog=availability.agendaReady&&data.multiPetReady;break;
      case 'schedule-editor': case 'schedule-options': localDialog=scheduleEditorReady;break;
      case 'location': localDialog=weather.enabled!==false||!!weather.location;break;
      case 'weather': case 'chat-photo': case 'install-app': case 'push-devices': localDialog=true;break;
    }
    setTutorial({scene:demonstration||localDialog||!scene.panel?scene:{...scene,panel:undefined},panel:demonstration});
    return !!demonstration||localDialog;
  };
  const agenda=data.careOccurrences??emptyAgenda;
  const visibleFeedback=pet&&careFeedback?.petIds.includes(pet.id)&&Date.now()-careFeedback.createdAt<15000?careFeedback:undefined;
  const timezoneFor=(target:Cultivation)=>target.condition?.timezone??data.acceptedCarePlans?.find(plan=>plan.cultivationId===target.id)?.timezone??data.profile.cultivationTimezone??'Asia/Jakarta';
  const sound=data.profile.soundEnabled;
  const rank=getRankInfo(data.totalCareCount),farmerRank={level:rank.level,title:rank.title,subtitle:rank.subtitle,currentCare:rank.current,targetCare:rank.max,description:''},dailyClaimed=data.dailyRewardDate===now.date;
  const select=(target:Cultivation)=>mutate('/cultivations/selection','PUT',{type:target.species.type,cultivation_id:target.id});
  const category=(next:PetType)=>{
    if(!data.multiPetReady){setData({...data,activePetType:next});return;}
    const focused=resolveFocusedPet(pets,next,data.selectedCultivations);
    const key=focused.type===next?focused.pet?.id||null:null;
    run(()=>mutate('/cultivations/selection','PUT',{type:next,cultivation_id:key}));
  };
  const complete=async(entry:InstanceSchedule)=>{
    const key=`${entry.id}:${entry.localDay??now.date}`,id=scheduleRequests.current.get(key)??crypto.randomUUID();
    scheduleRequests.current.set(key,id);
    const revision=screenRevision.current;
    const previousPet=pets.find(p=>p.id===entry.cultivationId);
    if(canAnimateOwnedPet(previousPet))primePetAudio(sound);
    const result=await mutate(`/schedules/${entry.id}/complete`,'POST',{client_event_id:id},'Perawatan jadwal tercatat.');
    const reaction=takeReaction(result,id,entry.cultivationId,undefined,previousPet?.visualState);
    if(reaction&&screenRevision.current===revision&&!document.querySelector('dialog[open]')){
      setPanel(previous=>previous??{kind:'care-reaction',reaction});
    }
    return result;
  };
  const newChat=()=>{setActiveConversationId(`draft-${crypto.randomUUID()}`);setChatContext(pet);navigate('chat_ai');};
  const photo=(target?:Cultivation)=>{setActiveConversationId(`draft-${crypto.randomUUID()}`);setChatContext(target||pet);setPhotoHelpRequested(true);navigate('chat_ai');};
  const reward=()=>run(()=>mutate('/rewards/daily','POST',{},'Kunjungan hari ini tercatat.'));
  const detail=(target:Cultivation)=>setPanel({kind:'detail',id:target.id});
  const openOccurrence=(item:CareOccurrence,fromDetail=false)=>setPanel({kind:'occurrence',id:item.cultivationId,item,fromDetail});
  const showNotificationActivity=async({target}:MemberNotification)=>{
    const revision=screenRevision.current;
    const {items}=await getCareOccurrences({from:target.localDate,to:target.localDate,cultivationId:target.cultivationId});
    if(!alive.current||revision!==screenRevision.current)return;
    const item=items.find(item=>item.id===target.occurrenceId);
    if(!item)throw new Error('Kegiatan ini tidak tersedia.');
    navigate('jadwal');setScheduleDate(target.localDate);setSchedulePet(target.cultivationId);openOccurrence(item);
  };
  const showNotificationPet=(id:string)=>{
    const found=pets.find(item=>item.id===id);
    if(found)detail(found);
  };
  const setNotificationSummary=({status,unreadCount,remindersEnabled}:NotificationSummary)=>{
    if(alive.current)setData(previous=>previous?{...previous,notificationSummary:{status,unreadCount,remindersEnabled}}:previous);
  };
  const reviewNewPet=async(id:string)=>{
    const revision=screenRevision.current;
    setPanel(null);
    try {
      const plan=await fetchPetPlan(id);
      if (plan.recommendation&&alive.current&&revision===screenRevision.current)
        setPanel(current=>current??{kind:'plan',id,initial:plan});
    } catch { /* Pet creation succeeded independently of recommendations. */ }
  };
  const openCustom=(target:Cultivation,slot?:CareSlot)=>{
    navigate('jadwal');setSchedulePet(target.id);
    setNewSchedule({petId:target.id,slot,revision:screenRevision.current});
  };
  const context=chatContext||pet;
  const draft=lessonQuestion?.id===activeConversationId?lessonQuestion:undefined;
  const contextPet=draft?chatContext:context;
  const openLesson=(slug='')=>navigate('tutorial_budidaya',slug);
  return <TutorialGuide memberId={memberId} available={availability} home={normalScreen==='beranda'&&!normalPanel} busy={busy||lock.current}
    onScene={setTutorialScene} onHome={()=>{if(normalScreen!=='beranda')navigate('beranda');}}>
    {({open,invitation})=><TutorialSceneContext.Provider value={tutorial?.scene??null}>
    <div className={`garden-app garden-app--${activeScreen}`}><a className="skip-link" href="#page-content">Lewati ke isi halaman</a><div className={`garden-shell garden-shell--${activeScreen} garden-shell--app`} data-screen={activeScreen}>
    <AppEnvironmentNotices backendUnavailable={!!connectionProblem}
      backendMessage={connectionProblem?`${connectionProblem} Data yang terlihat mungkin sudah berubah.`:undefined}/>
    {busy&&<p className="member-busy" role="status">Menyimpan…</p>}{error&&<div className="status-note status-note--warning" role="alert">{error}<button type="button" onClick={()=>setError('')}>Tutup</button></div>}
    {notificationIntent&&!tutorial&&!linkedNotification&&<div className="status-note">
      <button type="button" className="text-button" onClick={()=>openLinkedNotification(notificationIntent)}>Buka pengingat perangkat</button>
    </div>}
    <div id="page-content" tabIndex={-1}>
      {activeScreen==='beranda'&&<PetsHome pet={pet} pets={pets} type={type} ready={data.multiPetReady} profile={data.profile} now={now}
        schedules={data.schedules} agenda={data.conditionEngineReady?agenda:undefined} conditionStatus={data.conditionEngineStatus}
        stale={conditionStale} onOpenOccurrence={openOccurrence} totalCareCount={data.totalCareCount} totalPoints={data.totalPoints}
        unreadCount={data.notificationSummary?.unreadCount??0} onNotifications={()=>setPanel({kind:'notifications'})}
        streakDays={data.streakDays} dailyClaimed={dailyClaimed} obscured={!!panel} animationPaused={!!pet&&!!pausedPets[pet.id]}
        careSuccessId={visibleFeedback?.id} careOutcome={visibleFeedback?.outcome} onSelectCategory={category} onPick={()=>setPanel({kind:'pick'})}
        onAdd={()=>setPanel({kind:'add'})} onDetail={()=>pet&&detail(pet)} onCare={()=>pet&&setPanel({kind:'care',id:pet.id})}
        onBulk={()=>setPanel({kind:'bulk'})} onPhoto={()=>photo()} onComplete={complete} onNavigate={navigate}
        onSound={()=>run(()=>updateProfile({soundEnabled:!sound}))} onReward={reward} onTutorial={open}
        onCultivationTutorial={()=>openLesson()} tutorialInvitation={invitation}/>}
      {activeScreen==='tutorial_budidaya'&&<Suspense fallback={<main className="app-content" role="status">Memuat Tutorial Budidaya…</main>}>
        <MemberCultivation location={lessonLocation} demoView={tutorial?.scene.cultivationView} pets={pets} ready={data.multiPetReady} suspended={!!panel||!!linkedNotification} onOpen={openLesson} onStep={setLessonStep}
          onHome={()=>navigate('beranda')} onAdd={species=>setPanel({kind:'add',species})}
          onPet={target=>{navigate('pet_saya');detail(target);}}
          onChat={(species,target)=>{
            const id=`draft-${crypto.randomUUID()}`;
            setActiveConversationId(id);setChatContext(target);setPhotoHelpRequested(false);
            setLessonQuestion({id,slug:species.slug,question:`Apa yang perlu saya perhatikan saat mulai menanam ${species.name.toLocaleLowerCase('id-ID')} di pekarangan?`});
            navigate('chat_ai');
          }}/>
      </Suspense>}
      {activeScreen==='pet_saya'&&<PetLibrary pets={pets} ready={data.multiPetReady} onBack={()=>navigate('beranda')} onAdd={()=>setPanel({kind:'add'})} onDetail={detail} onBulk={()=>setPanel({kind:'bulk'})}/>}
      {activeScreen==='jadwal'&&<PetSchedules key={tutorial?'tutorial':`${schedulePet||'all'}:${scheduleDate||''}:${newSchedule?.revision??0}`} initialPetId={tutorial?undefined:schedulePet} initialDate={tutorial?undefined:scheduleDate}
        startEditor={!tutorial&&!!newSchedule&&newSchedule.petId===schedulePet} initialSlot={tutorial?undefined:newSchedule?.slot} pets={pets} schedules={data.schedules}
        defaults={data.defaultSchedules} plans={data.acceptedCarePlans} timezone={data.profile.cultivationTimezone} today={now.date} ready={data.multiPetReady}
        planning={data.carePlanningReady} agenda={data.conditionEngineReady?agenda:undefined} conditionStatus={data.conditionEngineStatus}
        stale={conditionStale} evaluatedAt={data.evaluatedAt} onOpenOccurrence={openOccurrence} onManage={()=>navigate('pet_saya')}
        onAddPet={()=>setPanel({kind:'add'})} onPlan={target=>setPanel({kind:'plan',id:target.id})} onComplete={complete} mutate={mutate}/>}
      {activeScreen==='jurnal'&&<PetJournal key={journalPet||'all'} activities={data.careRecords} total={data.journalTotal}
        hasMore={data.journalHasMore} initialPetId={journalPet} inspectionsReady={data.conditionEngineReady} inspectionRevision={inspectionRevision} onOpenOccurrence={openOccurrence}
        onBack={()=>navigate('beranda')} onLoadMore={async()=>{const page:JournalPage=await memberApi(`/member/journal?offset=${data.careRecords.length}`);if(alive.current)setData(prev=>prev?{...prev,careRecords:[...prev.careRecords,...page.items.filter(a=>!prev.careRecords.some(p=>p.id===a.id))],journalTotal:page.total,journalHasMore:page.hasMore}:prev);}}/>}
      {activeScreen==='chat_ai'&&<ChatAIScreen key={tutorial?'tutorial':'member'} conversationId={tutorial?null:activeConversationId} conversation={tutorial?undefined:conversations.find(c=>c.id===activeConversationId)} onConversationChange={onConversationChange} onOpenHistory={()=>{void refreshChats().catch(e=>setError(e.message));navigate('chat_history');}} onNewChat={newChat} openPhotoOnMount={!tutorial&&photoHelpRequested} onPhotoPromptOpened={acknowledgePhotoPrompt} initialQuestion={!tutorial?draft?.question:undefined} cultivationSpecies={draft?.slug??context?.species.slug} cultivationContext={contextPet?`${contextPet.nickname} · ${contextPet.species.name}`:undefined}/>}
      {activeScreen==='chat_history'&&<RiwayatChatScreen conversations={conversations} activeConversationId={activeConversationId} onBackToChat={()=>navigate('chat_ai')} onSelectConversation={c=>{void memberApi(`/member/chat/conversations/${c.id}`).then(value=>{onConversationChange(value);navigate('chat_ai');}).catch(e=>setError(e.message));}} onDeleteConversation={id=>run(()=>mutation(async()=>{await memberApi(`/member/chat/conversations/${id}`,'DELETE');await refreshChats();if(activeConversationId===id)setActiveConversationId(null);},'Percakapan dihapus.'))} onNewChat={newChat} onLoadMore={chatHasMore?()=>{void memberApi(`/member/chat/conversations?offset=${conversations.length}`).then(list=>{if(alive.current){setConversations(prev=>[...prev,...normalizeConversations(list.map((c:any)=>({...c,snippet:c.snippet||''})))]);setChatHasMore(list.length===20);}}).catch(e=>setError(e.message));}:undefined}/>}
      {activeScreen==='pengaturan'&&<PengaturanScreen memberId={memberId} userProfile={data.profile} farmerRank={farmerRank} onOpenEditProfile={()=>navigate('edit_profile')} onOpenRankPetani={()=>navigate('rank_petani')} onUpdateProfile={updateProfile} onLogout={onLogout} onTutorial={open}/>}
      {activeScreen==='rank_petani'&&<RankPetaniScreen farmerRank={farmerRank} onBack={()=>navigate('pengaturan')} onClaimDailyReward={reward} dailyClaimed={dailyClaimed} totalPoints={data.totalPoints}/>}
      {activeScreen==='edit_profile'&&<EditProfileScreen userProfile={data.profile} onSaveProfile={updateProfile} onBack={()=>navigate('pengaturan')}/>}
    </div>
    {panel?.kind==='add'&&<PetForm key={tutorial?.scene.panel??'add'} pets={pets} type={panel.species?'tunas':type} initialSpecies={panel.species} mutate={mutate} onCreated={data.carePlanningReady?reviewNewPet:undefined} onClose={()=>setPanel(null)}/>}
    {panel?.kind==='notifications'&&<NotificationInbox timezone={data.profile.cultivationTimezone??'Asia/Jakarta'}
      summary={data.notificationSummary} revision={data.evaluatedAt} onSummary={setNotificationSummary} onOpen={showNotificationActivity}
      onPet={showNotificationPet} onSettings={()=>navigate('pengaturan')} onClose={()=>setPanel(null)}/>}
    {linkedNotification&&<NotificationLinkDialog key={linkedNotification} id={linkedNotification} onOpen={showNotificationActivity} onClose={()=>setLinkedNotification(undefined)}/>}
    {panel?.kind==='pick'&&<PetPicker pets={pets} type={type} selectedId={pet?.id} onPick={select} onAdd={()=>setPanel({kind:'add'})} onManage={()=>navigate('pet_saya')} onClose={()=>setPanel(null)}/>}
    {panel?.kind==='bulk'&&<BulkCare pets={pets} initialSpecies={pet?.species.id} visiblePet={activeScreen==='beranda'?pet:undefined}
      conditionReady={data.conditionEngineReady} timezoneFor={timezoneFor} evaluatedAt={data.evaluatedAt}
      sound={sound} takeReaction={takeReaction} limit={data.bulkCareMaxPets||50} mutate={mutate} onClose={()=>setPanel(null)}/>}
    {modalPet&&panel?.kind==='edit'&&<PetForm pet={modalPet} pets={pets} mutate={mutate} onClose={()=>detail(modalPet)}/>}
    {modalPet&&panel?.kind==='archive'&&<PetArchive pet={modalPet} mutate={mutate} onClose={()=>setPanel(null)}/>}
    {modalPet&&panel?.kind==='care'&&<IndividualCare key={`${modalPet.id}:${tutorial?.scene.panel??''}`} pet={modalPet} sound={sound} takeReaction={takeReaction}
      timezone={data.conditionEngineReady?timezoneFor(modalPet):undefined} evaluatedAt={data.evaluatedAt}
      mutate={mutate} onClose={()=>setPanel(null)} onReview={()=>setPanel({kind:'edit',id:modalPet.id})}/>}
    {modalPet&&panel?.kind==='occurrence'&&<OccurrenceDialog key={panel.item.id} item={panel.item} pet={modalPet}
      sound={sound} mutate={mutate} takeReaction={takeReaction} evaluatedAt={data.evaluatedAt} onPhoto={()=>photo(modalPet)}
      onClose={()=>panel.fromDetail?detail(modalPet):setPanel(null)}/>}
    {modalPet&&panel?.kind==='detail'&&<PetDetail key={modalPet.id} pet={modalPet} sound={sound} animationPaused={!!pausedPets[modalPet.id]} onToggleAnimation={()=>setPausedPets(previous=>({...previous,[modalPet.id]:!previous[modalPet.id]}))} mutate={mutate} onClose={()=>setPanel(null)} onEdit={()=>setPanel({kind:'edit',id:modalPet.id})} onArchive={()=>setPanel({kind:'archive',id:modalPet.id})} onCare={()=>setPanel({kind:'care',id:modalPet.id})} onSchedule={()=>{setSchedulePet(modalPet.id);navigate('jadwal');}} onPhoto={()=>photo(modalPet)} onJournal={()=>{setJournalPet(modalPet.id);navigate('jurnal');}}
      planVersion={data.acceptedCarePlans?.find(plan=>plan.cultivationId===modalPet.id)?.version}
      conditionStatus={data.conditionEngineStatus} occurrences={agenda.filter(item=>item.cultivationId===modalPet.id)} stale={conditionStale}
      onOpenOccurrence={item=>openOccurrence(item,true)}
      onCultivationTutorial={!tutorial&&modalPet.species.status==='published'?()=>openLesson(modalPet.species.slug):undefined}
      onPlan={data.carePlanningReady&&modalPet.ownershipConfirmed?()=>setPanel({kind:'plan',id:modalPet.id,fromDetail:true}):undefined}/>}
    {modalPet&&panel?.kind==='plan'&&<PetCarePlan key={modalPet.id} pet={modalPet} initial={panel.initial} mutate={mutate}
      onClose={()=>panel.fromDetail?detail(modalPet):setPanel(null)} onCustom={slot=>openCustom(modalPet,slot)}/>}
    {panel?.kind==='care-reaction'&&<PetDialogFrame title="Perawatan jadwal tercatat" onClose={()=>setPanel(null)}>
      <PetPreview pet={panel.reaction.pet} event={panel.reaction.event} sound={sound}/>
      <p>{panel.reaction.pet.nickname!==panel.reaction.pet.species.name&&<><strong>{panel.reaction.pet.nickname}</strong> · </>}{petDescription(panel.reaction.pet)}</p>
      <button type="button" className="app-button" onClick={()=>setPanel(null)}>Selesai</button>
    </PetDialogFrame>}
    <BottomNavBar currentScreen={activeScreen} onNavigate={s=>{if(s==='jadwal')setSchedulePet(undefined);if(s==='beranda')setJournalPet(undefined);navigate(s);}}/>{toast&&<div className="app-toast" role="status"><Check size={20}/><span>{toast}</span></div>}
  </div></div></TutorialSceneContext.Provider>}
  </TutorialGuide>;
}
