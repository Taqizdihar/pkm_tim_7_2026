import { useEffect, useRef, useSyncExternalStore } from 'react';
import { PetVisual } from '../features/pets/PetVisual.tsx';
import { PublicRouteLink, type PublicAuthPath } from './MemberAuthForm.tsx';
import '../styles/welcome.css';

const farmPets = [
  { slug: 'petelur', name: 'Ayam Petelur', type: 'kuning', images: { normal: '/assets/generated/ayam-petelur.webp' } },
  { slug: 'kangkung', name: 'Kangkung', type: 'tunas', images: { normal: '/assets/generated/kangkung.webp' } },
  { slug: 'selada', name: 'Selada', type: 'tunas', images: { normal: '/assets/generated/selada.webp' } },
] as const;

const motionQuery = '(prefers-reduced-motion: reduce)';
function subscribeToMotion(update: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', update);
  return () => media.removeEventListener('change', update);
}
const reduceMotion = () => window.matchMedia(motionQuery).matches;

export function WelcomeScreen({ onNavigate }: { onNavigate: (path: PublicAuthPath) => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  const reduced = useSyncExternalStore(subscribeToMotion, reduceMotion);

  useEffect(() => {
    document.title = 'Virtual Farm Assistant · KWT Dewi Sri';
    window.scrollTo({ top: 0, behavior: 'instant' });
    title.current?.focus({ preventScroll: true });
  }, []);

  return <main className="farm-welcome">
    <header className="farm-welcome-identity">
      <img src="/assets/generated/logo-kwt-dewi-sri.png" alt="KWT Dewi Sri" width={2000} height={2000} />
      <h1 ref={title} tabIndex={-1}>Virtual Farm Assistant</h1>
    </header>
    <div className="farm-welcome-scene" aria-hidden="true">
      <div className="farm-welcome-ground">
        {farmPets.map(species => <div key={species.slug} className={`farm-welcome-plot farm-welcome-plot--${species.slug}`}>
          <PetVisual pet={{ species }} animated={!reduced} ambient={false} sound={false} />
        </div>)}
      </div>
    </div>
    <nav className="farm-welcome-actions" aria-label="Akses akun">
      <PublicRouteLink path="/login" onNavigate={onNavigate} className="app-button">Masuk</PublicRouteLink>
      <PublicRouteLink path="/register" onNavigate={onNavigate} className="app-button app-button--secondary">Daftar</PublicRouteLink>
    </nav>
  </main>;
}
