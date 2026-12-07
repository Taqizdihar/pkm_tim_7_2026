import {createContext, useContext, useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {ChevronRight, Download, Smartphone, WifiOff} from 'lucide-react';
import {isTutorialMutationGuardActive} from '../../api/memberApi.ts';
import {Dialog} from '../../components/ui/Dialog.tsx';
import {releaseMetaName} from '../../pwa/cachePolicy.ts';
import {isAppUpdateBlocked, trackEditedForm} from '../../pwa/updateSafety.ts';
import {useTutorialScene} from '../tutorial/tutorialScene.ts';
import './pwa.css';

type InstallResult = {outcome: 'accepted' | 'dismissed'};
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
  userChoice: Promise<InstallResult>;
}
type InstallState = 'checking' | 'available' | 'manual' | 'unsupported' | 'opened-as-app' | 'dismissed' | 'accepted';

interface PwaState {
  online: boolean;
  secure: boolean;
  supported: boolean;
  standalone: boolean;
  isAppleMobile: boolean;
  version: string;
  registration: ServiceWorkerRegistration | null;
  installState: InstallState;
  requestInstall: () => Promise<void>;
  waitingUpdate: boolean;
  updating: boolean;
  postponeUpdate: () => void;
  applyUpdate: () => void;
  updateMessage: string;
}

const defaultState: PwaState = {
  online: true, secure: false, supported: false, standalone: false, isAppleMobile: false,
  version: '9G', registration: null, installState: 'checking', requestInstall: async () => {},
  waitingUpdate: false, updating: false, postponeUpdate: () => {}, applyUpdate: () => {}, updateMessage: '',
};
const PwaContext = createContext(defaultState);
export const usePwa = () => useContext(PwaContext);

function getStandalone(display: MediaQueryList) {
  return display.matches || (navigator as Navigator & {standalone?: boolean}).standalone === true;
}

function getAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function askVersion(worker: ServiceWorker, receive: (value: string) => void) {
  const channel = new MessageChannel();
  const cleanup = () => { clearTimeout(timeout); channel.port1.close(); };
  const timeout = setTimeout(cleanup, 1500);
  channel.port1.onmessage = event => {
    if (/^[0-9a-f]{16}$/.test(event.data?.version ?? '')) receive(event.data.version);
    cleanup();
  };
  try { worker.postMessage({type: 'DEWI_SRI_RELEASE'}, [channel.port2]); }
  catch { cleanup(); }
  return cleanup;
}

export function PwaProvider({children}: {children: ReactNode}) {
  const [online, setOnline] = useState(navigator.onLine);
  const [standalone, setStandalone] = useState(() => getStandalone(matchMedia('(display-mode: standalone)')));
  const secure = window.isSecureContext;
  const supported = secure && 'serviceWorker' in navigator;
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [postponed, setPostponed] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);
  const [reloadReady, setReloadReady] = useState(false);
  const [updateMessage, setUpdateMessage] = useState('');
  const [version, setVersion] = useState('9G');
  const [installState, setInstallState] = useState<InstallState>('checking');
  const installPrompt = useRef<InstallPromptEvent | null>(null);
  const requestedUpdate = useRef<ServiceWorker | null>(null);
  const updateTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const display = matchMedia('(display-mode: standalone)');
    const syncOnline = () => setOnline(navigator.onLine);
    const syncDisplay = () => setStandalone(getStandalone(display));
    const captureInstall = (event: Event) => {
      if (!import.meta.env.PROD || !supported || typeof (event as InstallPromptEvent).prompt !== 'function') return;
      event.preventDefault();
      installPrompt.current = event as InstallPromptEvent;
      setInstallState('available');
    };
    const installed = () => {
      installPrompt.current = null;
      setInstallState('accepted');
      syncDisplay();
    };
    setInstallState(supported ? 'manual' : 'unsupported');
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    window.addEventListener('beforeinstallprompt', captureInstall);
    window.addEventListener('appinstalled', installed);
    display.addEventListener('change', syncDisplay);
    document.addEventListener('input', trackEditedForm, true);
    document.addEventListener('change', trackEditedForm, true);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
      window.removeEventListener('beforeinstallprompt', captureInstall);
      window.removeEventListener('appinstalled', installed);
      display.removeEventListener('change', syncDisplay);
      document.removeEventListener('input', trackEditedForm, true);
      document.removeEventListener('change', trackEditedForm, true);
    };
  }, [supported]);

  useEffect(() => {
    if (!standalone) return;
    document.documentElement.dataset.pwaStandalone = 'true';
    return () => { delete document.documentElement.dataset.pwaStandalone; };
  }, [standalone]);

  useEffect(() => {
    if (!supported || !import.meta.env.PROD) return;
    const serviceWorker = navigator.serviceWorker;
    let current: ServiceWorkerRegistration | undefined;
    let cancelled = false;
    let releaseVersion: (() => void) | undefined;
    let observedWorker: ServiceWorker | null = null;
    let lastCheck = Date.now();
    function syncRegistration() {
      if (!current || cancelled) return;
      const active = current.active?.state === 'activated' ? current.active : null;
      setRegistration(active ? current : null);
      setWaiting(current.waiting);
      const controller = serviceWorker.controller ?? active;
      if (controller && observedWorker !== controller) {
        observedWorker = controller;
        releaseVersion?.();
        releaseVersion = askVersion(controller, value => !cancelled && setVersion('9G · ' + value.slice(0, 8)));
      }
    }
    const observeUpdate = () => current?.installing?.addEventListener('statechange', syncRegistration);
    const checkUpdate = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine || Date.now() - lastCheck < 300_000) return;
      lastCheck = Date.now();
      void current?.update().catch(() => {});
    };
    const controllerChanged = () => {
      syncRegistration();
      if (!requestedUpdate.current || requestedUpdate.current !== serviceWorker.controller) return;
      requestedUpdate.current = null;
      clearTimeout(updateTimer.current);
      if (isAppUpdateBlocked() || isTutorialMutationGuardActive()) {
        setUpdating(false);
        setReloadReady(true);
        setUpdateMessage('Pembaruan siap. Selesaikan pekerjaan Anda, lalu muat ulang saat sudah siap.');
        return;
      }
      window.location.reload();
    };
    serviceWorker.addEventListener('controllerchange', controllerChanged);
    document.addEventListener('visibilitychange', checkUpdate);
    window.addEventListener('online', checkUpdate);
    const release = document.querySelector<HTMLMetaElement>(`meta[name="${releaseMetaName}"]`)?.content;
    const workerUrl = release && /^[a-f0-9]{16}$/.test(release) ? `/service-worker.js?v=${release}` : '/service-worker.js';
    void serviceWorker.register(workerUrl, {scope: '/', updateViaCache: 'none'}).then(handle => {
      if (cancelled) return;
      current = handle;
      current.addEventListener('updatefound', observeUpdate);
      observeUpdate();
      syncRegistration();
      void serviceWorker.ready.then(syncRegistration);
    }).catch(() => {});
    return () => {
      cancelled = true;
      releaseVersion?.();
      serviceWorker.removeEventListener('controllerchange', controllerChanged);
      current?.removeEventListener('updatefound', observeUpdate);
      current?.installing?.removeEventListener('statechange', syncRegistration);
      document.removeEventListener('visibilitychange', checkUpdate);
      window.removeEventListener('online', checkUpdate);
      clearTimeout(updateTimer.current);
    };
  }, [supported]);

  async function requestInstall() {
    const event = installPrompt.current;
    if (!event || standalone || isTutorialMutationGuardActive()) return;
    installPrompt.current = null;
    setInstallState('manual');
    try {
      await event.prompt();
      const choice = await event.userChoice;
      setInstallState(choice.outcome === 'accepted' ? 'accepted' : 'dismissed');
    } catch { setInstallState('manual'); }
  }

  function applyUpdate() {
    if (isTutorialMutationGuardActive() || isAppUpdateBlocked()) {
      setUpdateMessage('Selesaikan pekerjaan Anda sebelum memperbarui aplikasi.');
      return;
    }
    if (reloadReady) { window.location.reload(); return; }
    if (requestedUpdate.current || !waiting) return;
    requestedUpdate.current = waiting;
    setUpdating(true);
    setUpdateMessage('');
    try {
      waiting.postMessage({type: 'DEWI_SRI_ACTIVATE_UPDATE'});
      updateTimer.current = setTimeout(() => {
        requestedUpdate.current = null;
        setUpdating(false);
        setUpdateMessage('Pembaruan belum dapat diterapkan. Coba lagi.');
      }, 12000);
    } catch {
      requestedUpdate.current = null;
      setUpdating(false);
      setUpdateMessage('Pembaruan belum dapat diterapkan. Coba lagi.');
    }
  }

  return <PwaContext.Provider value={{
    online, secure, supported, standalone, isAppleMobile: getAppleMobile(), version, registration,
    installState: standalone ? 'opened-as-app' : installState, requestInstall, waitingUpdate: reloadReady || !!waiting && waiting !== postponed,
    updating, postponeUpdate: () => {
      setPostponed(waiting);
      setReloadReady(false);
      setUpdateMessage('');
    }, applyUpdate, updateMessage,
  }}>{children}</PwaContext.Provider>;
}

export function AppEnvironmentNotices({backendUnavailable = false, backendMessage}: {backendUnavailable?: boolean; backendMessage?: string}) {
  const pwa = usePwa();
  const tutorial = useTutorialScene();
  return <>
    {(!pwa.online || backendUnavailable) && <div className="pwa-notice pwa-notice--connection" role="status" data-tour="pwa.offline-status">
      <WifiOff size={20} aria-hidden="true" />
      <p>{pwa.online ? backendMessage ?? 'Server Dewi Sri belum dapat dihubungi. Data yang terlihat mungkin sudah berubah.'
        : 'Tidak ada koneksi internet. Data yang terlihat mungkin sudah berubah.'}</p>
    </div>}
    {!tutorial && (pwa.waitingUpdate || pwa.updateMessage) && <aside className="pwa-notice pwa-notice--update" aria-label="Pembaruan Dewi Sri" data-tour="pwa.update-notice">
      <div><strong>Pembaruan Dewi Sri tersedia</strong>
        {pwa.updateMessage && <p role="status">{pwa.updateMessage}</p>}
        {pwa.updating && <p role="status">Menerapkan pembaruan…</p>}
      </div>
      {pwa.waitingUpdate && <div className="pwa-actions">
        <button className="app-button" type="button" disabled={pwa.updating} onClick={pwa.applyUpdate}>Perbarui sekarang</button>
        <button className="app-button app-button--secondary" type="button" disabled={pwa.updating} onClick={pwa.postponeUpdate}>Nanti</button>
      </div>}
    </aside>}
  </>;
}

export function OfflineScreen({onRetry}: {onRetry: () => void}) {
  return <main className="member-load pwa-offline" data-tour="pwa.offline-status">
    <WifiOff size={32} aria-hidden="true" />
    <h1>Tidak ada koneksi internet</h1>
    <p role="status">Sambungkan perangkat ke internet untuk memuat Pet dan mencatat perawatan.</p>
    <button className="app-button" type="button" onClick={onRetry}>Coba lagi</button>
  </main>;
}

export function InstallAppEntry() {
  const pwa = usePwa();
  const scene = useTutorialScene();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const close = () => setOpen(false);
  const state = pwa.installState;
  const content = state === 'opened-as-app' ? <p>Dewi Sri sedang dibuka sebagai aplikasi.</p>
    : state === 'accepted' ? <p>Buka Dewi Sri dari ikonnya di perangkat setelah pemasangan selesai.</p>
    : !pwa.secure ? <p>Buka alamat Dewi Sri dengan HTTPS untuk melihat pilihan pemasangan.</p>
    : state === 'unsupported' ? <p>Pemasangan bergantung pada browser. Anda tetap bisa membuka Dewi Sri dari browser ini.</p>
    : pwa.isAppleMobile ? <>
      <ol>
        <li>Buka Dewi Sri di Safari.</li>
        <li>Buka Bagikan dari bilah browser atau menu halaman.</li>
        <li>Pilih Tambah ke Layar Utama. Aktifkan Buka sebagai App Web jika ditawarkan, lalu ketuk Tambah.</li>
        <li>Buka Dewi Sri dari ikon di layar utama.</li>
      </ol>
      <p>Untuk pengingat perangkat, buka Dewi Sri dari layar utama pada iOS atau iPadOS yang mendukungnya.</p>
    </> : <p>Buka menu browser. Pilih <strong>Pasang aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong> jika tersedia.</p>;
  return <>
    <div className="sc-card sc-link-list pwa-install-entry" data-tour="pwa.install-entry">
      <button type="button" data-tour="profile.install-app" onClick={() => setOpen(true)}>
        <Smartphone size={21} aria-hidden="true" />
        <span><strong>Pasang Dewi Sri</strong><small>{pwa.standalone ? 'Dibuka sebagai aplikasi' : 'Buka dari layar utama perangkat'}</small></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
    {(open || scene?.panel === 'install-app') && <Dialog className="sc-dialog pwa-install-dialog" labelledBy={titleId} onClose={close}>
      <section data-tour="pwa.install-dialog">
        <img src="/icons/icon-192.png" width="56" height="56" alt="" data-tour="pwa.install-icon" />
        <h2 id={titleId}>Pasang Dewi Sri</h2>
        <div className="pwa-install-instructions" data-tour="pwa.install-instructions">{content}</div>
        {state === 'dismissed' && <p role="status">Anda dapat mencoba lagi dari menu browser.</p>}
        <div className="pwa-actions">
          {state === 'available' && <button className="app-button" type="button" onClick={() => void pwa.requestInstall()} data-tour="pwa.install-action">
            <Download size={18} aria-hidden="true" />Pasang sekarang
          </button>}
          <button className="app-button app-button--secondary" type="button" onClick={close}>
            {state === 'available' ? 'Nanti saja' : 'Tutup'}
          </button>
        </div>
      </section>
    </Dialog>}
  </>;
}
