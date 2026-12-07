import {useCallback, useEffect, useRef, useState} from 'react';
import {memberApi, memberSessionGeneration} from '../../api/memberApi.ts';
import {beginAppMutation} from '../../pwa/updateSafety.ts';
import {usePwa} from './PwaProvider.tsx';
import {
  assertPushActionAllowed, clearBrowserPush, decodeVapidKey, installationId, listPushDevices,
  pushDeviceHints, rememberPushOwner, revokePendingDevice, subscriptionHash,
  type PushConfiguration, type PushDevices,
} from './pushClient.ts';

const noDevices: PushDevices = {items:[]};

export function usePushSettings(memberId:string, remindersEnabled:boolean) {
  const pwa = usePwa();
  const hasPush = typeof Notification !== 'undefined' && 'PushManager' in window;
  const canUse = pwa.secure && pwa.supported && hasPush && (!pwa.isAppleMobile || pwa.standalone);
  const registration = pwa.registration;
  const [permission, setPermission] = useState<NotificationPermission>(()=>hasPush?Notification.permission:'default');
  const [configuration,setConfiguration]=useState<PushConfiguration>();
  const [devices,setDevices]=useState<PushDevices>(noDevices);
  const [local,setLocal]=useState<{subscription:PushSubscription;hash:string}>();
  const [loadError,setLoadError]=useState('');
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [problem,setProblem]=useState('');
  const revision=useRef(0);
  const actionLocked=useRef(false);

  const refresh = useCallback(async() => {
    const current=++revision.current;
    if (hasPush) setPermission(Notification.permission);
    if (!pwa.online || (!import.meta.env.PROD && !registration)) return;
    const id=installationId();
    if (!id) return;
    try {
      const [config,subscription]=await Promise.all([
        memberApi<PushConfiguration>('/member/push/config'),
        registration?.pushManager?.getSubscription(),
      ]);
      const nextDevices=await listPushDevices(id);
      const nextLocal=subscription?{subscription,hash:await subscriptionHash(subscription)}:undefined;
      if (revision.current!==current) return;
      setConfiguration(config);
      setDevices(nextDevices);
      setLocal(nextLocal);
      setLoadError('');
      if(nextLocal&&nextLocal.hash===nextDevices.currentEndpointHash)rememberPushOwner(memberId);
    } catch (error) {
      if (revision.current===current) setLoadError((error as Error).message);
    }
  },[hasPush,memberId,pwa.online,registration,remindersEnabled]);

  useEffect(()=>{
    void refresh();
    const focus=()=>{void refresh();};
    window.addEventListener('focus',focus);
    return ()=>{revision.current++;window.removeEventListener('focus',focus);};
  },[refresh]);

  const currentDevice=devices.items.find(device=>device.current&&device.active);
  const matches=!!local&&!!currentDevice&&local.hash===devices.currentEndpointHash;
  const active=canUse&&pwa.online&&configuration?.ready&&permission==='granted'&&matches&&remindersEnabled&&configuration.workerStatus==='running';
  const canSubscribe=canUse&&pwa.online&&!!registration&&permission!=='denied'&&!!configuration?.ready&&!!configuration.vapidPublicKey;
  const canActivate=canSubscribe&&remindersEnabled&&(!matches||permission!=='granted');

  function action(handler:()=>Promise<string>) {
    if (actionLocked.current) return;
    try { assertPushActionAllowed(); }
    catch(error){setProblem((error as Error).message);return;}
    actionLocked.current=true;
    const complete=beginAppMutation();
    setBusy(true);
    setFeedback('');
    setProblem('');
    void handler().then(setFeedback).catch(error=>setProblem((error as Error).message)).finally(()=>{
      complete();
      actionLocked.current=false;
      setBusy(false);
      void refresh();
    });
  }

  function activate(deviceLabel?:string) {
    const id=installationId();
    if (!canActivate || !registration || !configuration?.vapidPublicKey || !id) return;
    const key=decodeVapidKey(configuration.vapidPublicKey);
    action(async()=>{
      const session=memberSessionGeneration();
      const allowed=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
      setPermission(allowed);
      if (allowed!=='granted') return allowed==='denied'?'Izin ditolak. Ubah izin melalui pengaturan browser atau perangkat.':'Izin notifikasi belum diberikan.';
      const checkSession=()=>{
        assertPushActionAllowed();
        if(session!==memberSessionGeneration())throw new Error('Sesi telah berubah. Masuk kembali untuk mengaktifkan notifikasi.');
      };
      checkSession();
      // A local subscription without this installation's confirmed record may belong to a prior account.
      if(local&&!matches){
        await local.subscription.unsubscribe();
        checkSession();
      }
      const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      try {
        checkSession();
        await revokePendingDevice(memberId);
        checkSession();
        await memberApi('/member/push/subscriptions','POST',{
          ...subscription.toJSON(),expirationTime:subscription.expirationTime??null,installationId:id,...pushDeviceHints(),
          ...(deviceLabel?.trim()?{label:deviceLabel.trim()}:{}),
        });
      } catch (error) {
        if(session===memberSessionGeneration())await subscription.unsubscribe().catch(()=>false);
        throw error;
      }
      rememberPushOwner(memberId);
      return 'Perangkat terhubung ke akun Anda.';
    });
  }

  function deactivate(id:string) {
    action(async()=>{
      await memberApi(`/member/push/subscriptions/${encodeURIComponent(id)}`,'DELETE');
      if(devices.items.some(device=>device.id===id&&device.current))await clearBrowserPush(memberId);
      return 'Notifikasi untuk perangkat ini dinonaktifkan.';
    });
  }

  function sendTest() {
    const id=installationId();
    if(!currentDevice||!matches||permission!=='granted'||!id||!configuration?.testNotificationsEnabled)return;
    action(async()=>{
      const result=await memberApi<{accepted:boolean}>(`/member/push/subscriptions/${encodeURIComponent(currentDevice.id)}/test`,'POST',{installationId:id});
      if(!result.accepted)throw new Error('Layanan push belum menerima permintaan uji.');
      return 'Permintaan uji diterima layanan push.';
    });
  }

  const status = !pwa.online?'Sambungkan perangkat ke internet'
    : !pwa.secure?'Buka Dewi Sri melalui HTTPS'
    : pwa.isAppleMobile&&!pwa.standalone?'Pasang ke Layar Utama untuk menerima notifikasi'
    : !canUse?'Browser belum mendukung notifikasi perangkat'
    : permission==='denied'?'Izin notifikasi ditolak'
    : !registration?'Notifikasi perangkat belum tersedia'
    : loadError?'Status perangkat belum dapat diperiksa'
    : !configuration?'Memeriksa layanan notifikasi…'
    : matches&&!remindersEnabled?'Perangkat terhubung · pengingat dijeda'
    : matches&&configuration.workerStatus!=='running'?'Perangkat terhubung · pengiriman belum tersedia'
    : active?'Aktif di perangkat ini'
    : !configuration.ready?'Layanan notifikasi belum tersedia'
    : !remindersEnabled?'Pengingat perawatan dijeda'
    : 'Belum diaktifkan';

  return {activate,active,busy,canActivate,currentDevice,deactivate,devices:devices.items,feedback,
    loadError,online:pwa.online,problem,refresh,sendTest,status,permission,standalone:pwa.standalone,
    canEnableReminders:canSubscribe&&!remindersEnabled,
    testAvailable:!!configuration?.testNotificationsEnabled&&matches&&permission==='granted'&&pwa.online};
}

export type PushSettings = ReturnType<typeof usePushSettings>;
