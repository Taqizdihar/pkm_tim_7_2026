import {useCallback,useEffect,useRef,useState} from 'react';
import {Check} from 'lucide-react';
import CatalogApp from './CatalogApp.tsx';
import {clearMemberMemory,memberApi,MemberApiError} from './api/memberApi.ts';
import type {MemberSession} from './api/memberTypes.ts';
import {WelcomeScreen} from './components/WelcomeScreen.tsx';
import {LoginScreen} from './components/LoginScreen.tsx';
import {RegisterScreen,type RegistrationForm} from './components/RegisterScreen.tsx';
import type {PublicAuthPath} from './components/MemberAuthForm.tsx';
import {ChangePasswordScreen} from './components/ChangePasswordScreen.tsx';
import {MemberGarden} from './features/pets/MemberGarden.tsx';
import {PetMotionProvider} from './features/pets/animation/motionPreference.tsx';
import {AppEnvironmentNotices,OfflineScreen,usePwa} from './features/pwa/PwaProvider.tsx';
import {
  broadcastMemberLogout,clearBrowserPush,completeLocalLogout,installationId,memberLogoutSignalKey,
  notificationFromLocation,pendingLocalLogout,queueLocalLogout,revokePendingDevice,
} from './features/pwa/pushClient.ts';
import {isNotificationId,notificationOpenType} from './pwa/pushPayload.ts';
import {WeatherProvider} from './features/weather/WeatherProvider.tsx';

function route(destination:string,notificationId?:string|null,push=false) {
  const url=new URL(destination,location.origin);
  if(notificationId)url.searchParams.set('notification',notificationId);
  if(push)history.pushState({},'',url);
  else history.replaceState({},'',url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function logoutOnServer() {
  return memberApi('/auth/logout','POST',{installationId:installationId()});
}

function cultivationDestination() {
  return location.pathname === '/' && new URLSearchParams(location.search).get('screen') === 'tutorial_budidaya'
    ? `/${location.search}` : undefined;
}

async function sessionFailure(problem:unknown) {
  if(!navigator.onLine)return 'Tidak ada koneksi internet.';
  try{
    const health=await fetch('/api/v1/health/database',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(2500)});
    if(health.status===503&&(await health.json()).error?.code==='DATABASE_UNAVAILABLE')
      return 'Penyimpanan Dewi Sri belum dapat dihubungi. Coba lagi sebentar.';
  }catch{ /* The original error describes backend reachability. */ }
  return (problem as Error).message;
}

export default function App() {
  const {online}=usePwa();
  const [member,setMember]=useState<MemberSession|null>(null);
  const [checking,setChecking]=useState(true);
  const [error,setError]=useState('');
  const [sessionNotice,setSessionNotice]=useState('');
  const [registeredMemberId,setRegisteredMemberId]=useState<string|null>(null);
  const [path,setPath]=useState(location.pathname);
  const [search,setSearch]=useState(location.search);
  const [notification,setNotification]=useState(notificationFromLocation);
  const memberRef=useRef(member);
  const localLogout=useRef(pendingLocalLogout());
  const pendingCultivation=useRef(cultivationDestination());
  const signingOut=useRef(false);
  const registering=useRef(false);
  const inspection=useRef(0);
  memberRef.current=member;

  useEffect(()=>{
    if(!registeredMemberId)return;
    if(registeredMemberId!==member?.id){setRegisteredMemberId(null);return;}
    const timer=window.setTimeout(()=>setRegisteredMemberId(null),4600);
    return ()=>window.clearTimeout(timer);
  },[registeredMemberId,member?.id]);

  const checkPendingDevice=useCallback((session:MemberSession)=>{
    if(session.must_change_password)return;
    void revokePendingDevice(session.id).then(wasPending=>{
      if(wasPending&&memberRef.current?.id===session.id)setSessionNotice('');
    }).catch(()=>{
      if(memberRef.current?.id===session.id)setSessionNotice('Pengiriman ke perangkat ini belum dapat dihentikan dari server. Dewi Sri akan mencoba lagi saat sesi diperiksa.');
    });
  },[]);

  const inspect=useCallback(async()=>{
    if(signingOut.current||registering.current)return;
    if(!navigator.onLine){setChecking(false);return;}
    const attempt=++inspection.current;
    try {
      const session=await memberApi<MemberSession>('/auth/me');
      if(attempt!==inspection.current)return;
      const pending=localLogout.current??pendingLocalLogout();
      if(pending===session.id){
        await logoutOnServer();
        if(attempt!==inspection.current)return;
        completeLocalLogout(session.id);
        localLogout.current=null;
        clearMemberMemory();
        setMember(null);
        setError('');
        setSessionNotice('Anda sudah keluar dari akun di perangkat ini.');
        route('/login');
        return;
      }
      if(pending){
        completeLocalLogout();
        localLogout.current=null;
      }
      const previous=memberRef.current;
      if(previous&&previous.id!==session.id){
        void clearBrowserPush(previous.id);
        clearMemberMemory(session.csrfToken);
        setNotification(null);
      }
      setMember(session);
      setError('');
      checkPendingDevice(session);
    } catch(problem) {
      if(attempt!==inspection.current || (problem as Error).name==='AbortError')return;
      if(problem instanceof MemberApiError&&problem.status===401){
        if(localLogout.current){completeLocalLogout();localLogout.current=null;}
        clearMemberMemory();
        setMember(null);
        setError('');
      }else{
        const message=await sessionFailure(problem);
        if(attempt===inspection.current)setError(message);
      }
    } finally {
      if(attempt===inspection.current)setChecking(false);
    }
  },[checkPendingDevice]);

  useEffect(()=>{
    void inspect();
    const update=()=>{setPath(location.pathname);setSearch(location.search);setNotification(notificationFromLocation());};
    const changed=(event:Event)=>{
      if((event as CustomEvent).detail==='PASSWORD_CHANGE_REQUIRED'){void inspect();return;}
      if(signingOut.current)return;
      inspection.current++;
      clearMemberMemory();
      setChecking(false);
      setMember(null);
      route('/login',notificationFromLocation());
    };
    const received=(event:MessageEvent)=>{
      const source=event.source;
      if(!source||!('scriptURL' in source)||source.scriptURL!==new URL('/service-worker.js',location.origin).href)return;
      const id=event.data?.notificationId;
      if(event.data?.type!==notificationOpenType||!isNotificationId(id))return;
      const url=new URL(location.href);
      url.searchParams.set('notification',id);
      history.replaceState(history.state,'',url);
      setSearch(url.search);
      setNotification(id);
      void inspect();
    };
    const signedOutElsewhere=(event:StorageEvent)=>{
      if(event.key!==memberLogoutSignalKey||!event.newValue||event.newValue!==memberRef.current?.id)return;
      inspection.current++;
      localLogout.current=pendingLocalLogout();
      clearMemberMemory();
      setMember(null);
      setChecking(false);
      setError('');
      route('/login');
    };
    window.addEventListener('popstate',update);
    window.addEventListener('member-auth-change',changed);
    window.addEventListener('focus',inspect);
    window.addEventListener('online',inspect);
    window.addEventListener('storage',signedOutElsewhere);
    navigator.serviceWorker?.addEventListener('message',received);
    return ()=>{
      window.removeEventListener('popstate',update);
      window.removeEventListener('member-auth-change',changed);
      window.removeEventListener('focus',inspect);
      window.removeEventListener('online',inspect);
      window.removeEventListener('storage',signedOutElsewhere);
      navigator.serviceWorker?.removeEventListener('message',received);
    };
  },[inspect]);

  useEffect(()=>{
    if(checking||error)return;
    if(!member){
      if(path!=='/login'&&path!=='/register'&&(path!=='/'||search)){
        pendingCultivation.current=cultivationDestination()??pendingCultivation.current;
        route('/login',notification);
      }
    }else if(member.must_change_password&&path!=='/change-password')route('/change-password',notification);
    else if(['/login','/register','/forgot-password'].includes(path))route('/?screen=beranda',notification);
  },[member,checking,error,path,search,notification]);

  const acceptLogin=(session:MemberSession,registered=false)=>{
    inspection.current++;
    clearMemberMemory(session.csrfToken);
    localLogout.current=null;
    completeLocalLogout();
    setChecking(false);
    setSessionNotice('');
    setRegisteredMemberId(registered?session.id:null);
    setError('');
    setMember(session);
    checkPendingDevice(session);
    const destination=registered?'/?screen=beranda':pendingCultivation.current??'/?screen=beranda';
    if(!session.must_change_password)pendingCultivation.current=undefined;
    route(session.must_change_password?'/change-password':destination,registered?null:notification);
  };

  const register=async(data:RegistrationForm)=>{
    if(registering.current)return;
    registering.current=true;
    inspection.current++;
    try {
      const created=await memberApi<MemberSession>('/auth/register','POST',data);
      // The 201 confirms the account exists. Verify the browser can send the new cookie before leaving the form.
      const session=await memberApi<MemberSession>('/auth/me').catch(()=>null);
      if(session&&session.id===created.id&&session.csrfToken===created.csrfToken){
        acceptLogin(session,true);
      }else{
        clearMemberMemory();
        setSessionNotice('Akun berhasil dibuat. Silakan masuk menggunakan nomor HP atau email dan kata sandi Anda.');
        setError('');
        route('/login');
      }
    }finally{
      registering.current=false;
    }
  };

  const navigateAuth=(destination:PublicAuthPath)=>{
    setSessionNotice('');
    route(destination,destination==='/'?null:notification,true);
  };

  const logout=async()=>{
    const session=memberRef.current;
    if(!session||signingOut.current)return;
    signingOut.current=true;
    pendingCultivation.current=undefined;
    inspection.current++;
    try {
      if(!navigator.onLine)throw new Error('offline');
      await logoutOnServer();
      completeLocalLogout(session.id);
      localLogout.current=null;
      setSessionNotice('');
    } catch {
      queueLocalLogout(session.id);
      localLogout.current=session.id;
      setSessionNotice('Anda keluar di perangkat ini. Penghentian notifikasi di server menunggu sambungan.');
    } finally {
      clearMemberMemory();
      void clearBrowserPush(session.id);
      broadcastMemberLogout(session.id);
      setMember(null);
      setChecking(false);
      setError('');
      route('/login');
      signingOut.current=false;
    }
  };

  const consumeNotification=(id:string)=>{
    if(notification!==id)return;
    const url=new URL(location.href);
    url.searchParams.delete('notification');
    history.replaceState(history.state,'',url);
    setSearch(url.search);
    setNotification(null);
  };
  const retry=()=>{setChecking(true);void inspect();};

  if(!online&&!member&&path!=='/register')return <OfflineScreen onRetry={retry}/>;
  if(checking)return <main className="member-load" role="status">Memeriksa sesi anggota…</main>;
  if(!member&&path==='/'&&!search&&!notification)return <WelcomeScreen onNavigate={navigateAuth}/>;
  if(error&&!member&&path!=='/register')return <main className="member-load"><h1>Akses belum tersedia</h1><p role="alert">{error}</p>
    <button className="app-button" type="button" onClick={retry}>Coba lagi</button></main>;
  if(!member)return <>
    <AppEnvironmentNotices/>
    {path==='/register'
      ?<RegisterScreen online={online} onRegister={register} onNavigate={navigateAuth}/>
      :<LoginScreen notice={sessionNotice} onLoginSuccess={acceptLogin} onNavigate={navigateAuth}/>}
  </>;
  if(member.must_change_password||path==='/change-password')return <ChangePasswordScreen required={!!member.must_change_password}
    onSuccess={acceptLogin} onLogout={()=>void logout()}/>;
  return <CatalogApp><PetMotionProvider key={member.id} memberId={member.id}><WeatherProvider memberId={member.id}>
    {sessionNotice&&<p className="status-note" role="status">{sessionNotice}</p>}
    {registeredMemberId===member.id&&<div className="app-toast app-toast--registration" role="status">
      <Check size={20} aria-hidden="true"/>
      <span>Akun berhasil dibuat. Selamat datang di Dewi Sri!</span>
    </div>}
    <MemberGarden memberId={member.id} onLogout={()=>void logout()} connectionProblem={error}
      notificationIntent={notification} onNotificationOpened={consumeNotification}/>
  </WeatherProvider></PetMotionProvider></CatalogApp>;
}
